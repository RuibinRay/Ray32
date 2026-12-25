/*
 * PORTRAY: a quarter of a million grains of sand on a violet table, all of them simulated on the graphics card.
 * A word or a picture becomes a map of how much sand belongs where. Every grain gets one place in it, the wind takes
 * the old picture apart from one side, and each grain finds its way to its new place. Where grains pile up there is
 * height, and the height is lit by one low warm lamp, so what you see is sand and shadow, never a drawn outline.
 * The table is measured in CSS pixels, middle of the window = 0, y points away from you.
 */
import { Stage, calm, CAP, params } from '../engine/stage.js';
import { room, start, el } from '../engine/frame.js';
import { context, Program, pass, texture, target, loadImage, GLSL } from '../engine/gl.js';
import { clamp, lerp, rng, smooth, TAU, upright } from '../engine/math.js';
import { GLYPHS } from '../glyphs.js';

const SIDE = 500, N = SIDE * SIDE;              // 500 x 500 = 250,000 grains, one pixel each in the state textures
const TILT = 0.42;                              // the table leans away from you by this much

/* ---------------------------------------------------------------- shared by all shaders */
const VIEW = `uniform vec2 win; uniform vec4 cam, land; uniform vec3 lamp;
vec4 project(vec3 w){ float d = cam.z + w.y * cam.y - w.z * cam.x; return vec4(vec2(w.x, w.y * cam.x + w.z * cam.y) * cam.z / (win * .5), ((d - cam.z * .3) / (cam.z * 1.6) * 2. - 1.) * d, d); }
vec2 onTable(vec2 s){ float y = s.y * cam.z / (cam.z * cam.x - s.y * cam.y); return vec2(s.x * (cam.z + y * cam.y) / cam.z, y); }
vec2 inLand(vec2 p){ return (p - land.xy) / land.zw; }`;
/* Where words stand (header, name, next room) most grains stay away and the rest go dark: 0 there, 1 where the sand is free. Never as a
   box: sand that is part of the picture ends in an uneven edge, sand far from its place (loose) fades over a long way (wide, in pixels). A thick
   cloud hides the table however few grains are left, so it is the colour that has to fade, not only the number, and the finished one: in
   the light before that a glowing cloud stays white for half of the way and then breaks off */
const HUSH = `uniform vec4 quiet[4]; uniform float wide;
float free_(vec4 s, float loose, float own){ vec2 p = (s.xy / s.w * .5 + .5) * win; float k = 1., rough = 5. + 4. * sin(p.x * .043 + 1.4 * sin(p.y * .027)) + 3. * sin(p.y * .061 + p.x * .019);
  for (int i = 0; i < 4; i++) { float w = mix(24., i == 0 ? wide * .5 : wide, loose); k *= smoothstep(0., w, length(max(max(quiet[i].xy - p, p - quiet[i].zw), 0.)) + mix(rough, (own - .5 + .55 * sin(p.x * .019 + 1.7 * sin(p.x * .011 + p.y * .008))) * .2 * w, loose)); } return k; }`;
const DICE = `vec4 dice(vec2 p){ vec4 q = fract(vec4(p.xyxy) * vec4(.1031, .1030, .0973, .1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }`;
const STATE = `uniform EXACT tA; uniform highp sampler2D tB, tC; ivec2 cell(int i){ return ivec2(i % ${SIDE}, i / ${SIDE}); }`;

/* the wind: a flow without sources, so sand is carried in streams and never clumps for no reason */
const WIND = `${GLSL.hash}${GLSL.noise}uniform vec4 land; uniform float t; uniform vec2 sweep;
float psi(vec2 p){ return vnoise(vec3(p / 250., t * .42)) + .42 * vnoise(vec3(p / 104. + 7., t * .7 + 3.)); }
void main(){ vec2 p = land.xy + gl_FragCoord.xy / vec2(160., 100.) * land.zw; const float e = 6.; vec2 g = vec2(psi(p + vec2(e, 0)) - psi(p - vec2(e, 0)), psi(p + vec2(0, e)) - psi(p - vec2(0, e))) / (2. * e); o = vec4(vec2(g.y, -g.x) * 104000. + sweep * 210., 0., 1.); }`;

/* one step for every grain: A = x, y, height, time until it is let go. B = speed x, speed y, heat, how far from home (0 to 1). C = colour */
const STEP = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
layout(location=0) out EXACT4 A; layout(location=1) out vec4 B; layout(location=2) out vec4 C;
${STATE}${DICE}
uniform highp sampler2D tGoal, tTint, tWind; uniform vec4 land, hand, burst; uniform vec2 push, sweep, live, sway; uniform float dt, change, gale, span;
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy); vec4 a = exact(tA, c), b = texelFetch(tB, c, 0), g = texelFetch(tGoal, c, 0); C = texelFetch(tC, c, 0); vec4 tint = texelFetch(tTint, c, 0), r = dice(vec2(c) + 1.);
  vec2 p = a.xy, v = b.xy; float z = a.z, wait = a.w, heat = b.z;
  if (change > .5) { wait = .04 + .80 * clamp(dot(p, sweep) / span + .5, 0., 1.) + .42 * r.x * r.x; if (g.w > .5) wait += .2 * r.y; }          // the wind arrives from one side
  wait -= dt; float age = max(-wait, 0.), go = step(wait, 0.);
  float blow = gale * go * smoothstep(0., .18, age) * (1. - smoothstep(.42 + .5 * r.y, 1.25 + .6 * r.y, age)), pull = go * mix(smoothstep(0., .7, age), smoothstep(.12, 1.5, age), gale);
  vec2 home = g.xy + live * g.z + sway * (1. - g.w), wind = texture(tWind, (p - land.xy) / land.zw).xy; float firm = g.w > .5 ? 7. : 30.;
  float grip = 1. - exp(-dt * 5.2 * blow);
  v += (wind * (.55 + .9 * r.y) - v) * grip;                    // the wind takes it along
  float K = firm * pull * (.5 + r.z);                           // a spring, a little different for every grain,
  float D = 1.42 * sqrt(K) + .5;                                // well damped,
  v = (v + (home - p) * K * dt)                                 // brings it to its place
    / (1. + D * dt + K * dt * dt);
  if (wait > 0.) v *= exp(-dt * (z < 4. ? 8. : 1.2));
  /* a palm: it takes sand along and heaps it up in front */
  vec2 q = p - hand.xy; float l = length(q) + 1e-3, w = hand.w * smoothstep(hand.z, hand.z * .70, l) * smoothstep(120., 40., z), f = length(push);
  if (w > .002) { vec2 n = q / l; v = mix(v, push * (.42 + .55 * r.x) + n * f * (.22 + .5 * r.y), min(1., w * dt * 26.)); p += n * (hand.z - l) * w * min(1., dt * 9.); wait = max(wait, (.55 + 1.7 * r.z * r.z + .5 * r.x) * step(.05, w)); z += w * f * dt * .55 * r.w; }
  /* a tap throws sand up */
  q = p - burst.xy; l = length(q) + 1e-3; w = burst.w * smoothstep(burst.z, 0., l); if (w > .001) { v += q / l * w * (260. + 620. * r.x); z += w * (20. + 150. * r.w * r.w); wait = max(wait, .35 + 1.1 * r.y); }
  float s = length(v); v *= min(1., 1700. / max(s, 1.)); p += v * dt;
  float up = blow * (14. + 190. * r.w * r.w) + min(s * .035, 34.) * (.3 + r.x) * go; z += (up - z) * (1. - exp(-dt * (up > z ? 5. : wait > 0. ? 2.4 : 3.6)));
  float hot = clamp(s / 1000., 0., 1.); heat += (hot - heat) * (1. - exp(-dt * (hot > heat ? 8. : 1.9))); C += (tint - C) * (1. - exp(-dt * 2.6)) * go;
  float loose = smoothstep(14., 90., length(home - p)); loose = b.w + (loose - b.w) * (1. - exp(-dt * (loose > b.w ? 18. : 3.)));
  A = exactly(vec4(p, max(z, 0.), wait)); B = vec4(v, heat, loose); }`;

/* how much sand lies where (red), and how much is in the air above it, dropped along the light (green) */
const HEAP_V = `${STATE}uniform vec4 land; uniform vec3 lamp; uniform float dot_; out vec2 w;
void main(){ vec4 a = exact(tA, cell(gl_VertexID)); float fly = smoothstep(2.5, 11., a.z); vec2 p = a.xy - lamp.xy / lamp.z * a.z * .8; gl_Position = vec4((p - land.xy) / land.zw * 2. - 1., 0., 1.); gl_PointSize = dot_; w = vec2(1. - fly, fly); }`;
const HEAP_F = `in vec2 w; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float k = max(1. - dot(q, q), 0.); o = vec4(w * k * k, 0., 1.); }`;
const SMOOTH = `uniform sampler2D tX; uniform vec2 d; void main(){ ivec2 c = ivec2(gl_FragCoord.xy); vec2 e = 1. / vec2(textureSize(tX, 0)), u = gl_FragCoord.xy * e; vec4 s = texture(tX, u) * .2042; s += (texture(tX, u + d * e * 1.407) + texture(tX, u - d * e * 1.407)) * .3040; s += (texture(tX, u + d * e * 3.294) + texture(tX, u - d * e * 3.294)) * .0939; o = s; }`;
/* height, slope and shade of the heaps */
const RELIEF = `uniform sampler2D tX; uniform vec4 land; uniform vec3 lamp; uniform float per, top; float H(vec2 u){ float h = texture(tX, u).x * per; return top * (1. - exp(-h / top)); }
void main(){ vec2 z = vec2(textureSize(tX, 0)), e = 1. / z, u = gl_FragCoord.xy * e, px = land.zw * e; float h = H(u); vec2 g = vec2(H(u + vec2(e.x, 0)) - H(u - vec2(e.x, 0)), H(u + vec2(0, e.y)) - H(u - vec2(0, e.y))) / (2. * px);
  float s = 0., rise = lamp.z / length(lamp.xy); vec2 dir = normalize(lamp.xy) / land.zw; for (int i = 1; i <= 16; i++) { float k = float(i) * (1.6 + float(i) * .34); s = max(s, (H(u + dir * k) - h - k * rise) / (1.6 + k * .11)); }
  o = vec4((1. - clamp(s, 0., 1.)) * exp(-texture(tX, u).y * 1.9), h, g); }`;

/* ---------------------------------------------------------------- what you see */
const LIT = `const vec3 KEY = vec3(1., .74, .44) * 3.3, SKY = vec3(.21, .15, .46);
float pool(vec2 p, vec2 win){ vec2 q = (p - win * vec2(-.10, .10)) / (win * vec2(.66, .74)); return exp(-dot(q, q) * 1.05); }
vec3 film(vec3 c){ c *= .92; c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14); c = clamp(c, 0., 1.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }`;
const TABLE = `${GLSL.hash}${GLSL.noise}${VIEW}${LIT}uniform sampler2D tR; uniform float pr;
void main(){ vec2 p = onTable(gl_FragCoord.xy / pr - win * .5); vec4 r = texture(tR, inLand(p)); vec3 n = normalize(vec3(-r.zw * .6, 1.)); float dl = max(dot(n, lamp), 0.) / lamp.z, k = pool(p, win);
  float grain = hash12(floor(p * 1.1)), cloth = .90 + .20 * vnoise(p * .035) + .10 * (grain - .5); vec3 base = vec3(.0128, .0074, .0290) * cloth; vec3 c = base * (KEY * .62 * dl * r.x * k * vec3(.86, .92, 1.15) + SKY * 1.5 * (.4 + .6 * k)); o = vec4(film(c), 1.); }`;
/* lying grains: small, solid, each with its own tilt */
const GRAIN_V = `${STATE}${DICE}${VIEW}${HUSH}${LIT}uniform highp sampler2D tR; uniform float pr, size, t; flat out vec3 col; flat out float big;
void main(){ ivec2 i = cell(gl_VertexID); vec4 a = exact(tA, i); if (a.z > 5.) { gl_Position = vec4(3., 3., 3., 1.); gl_PointSize = 0.; return; } vec4 b = texelFetch(tB, i, 0), q = texelFetch(tC, i, 0), r = dice(vec2(i) + 1.); vec4 h = textureLod(tR, inLand(a.xy), 0.);
  vec3 n = normalize(vec3(-h.zw * 1.75, 1.) + (r.xyz - .5) * vec3(.62, .62, .3)), alb = pow(q.rgb, vec3(2.2)) * (.74 + .52 * r.w); float dl = max(dot(n, lamp), 0.), k = pool(a.xy, win), sh = mix(h.x, 1., clamp(a.z * .1, 0., 1.));
  float lone = smoothstep(1.2, .2, h.y); vec3 c = alb * (KEY * dl * sh * (.25 + .85 * k) * 1.12 + SKY * (.30 + .45 * n.z) * (.45 + .55 * k)) * mix(1., .42, lone);
  vec3 f = normalize(vec3((r.zw - .5) * 1.7 + .05 * sin(t * .8 + r.xy * 6.28), 1.)), hv = normalize(lamp + vec3(0., -cam.y, cam.x)); c += KEY * alb * pow(max(dot(f, hv), 0.), 240.) * 9. * sh * k;
  c += vec3(1., .25, .22) * b.z * b.z * alb * 2.6;
  gl_Position = project(vec3(a.xy, a.z + h.y * .92 + r.x * 1.3)); float k_ = free_(gl_Position, b.w, r.z); if (r.w < (1. - k_) * .72) { gl_Position = vec4(3., 3., 3., 1.); gl_PointSize = 0.; return; } col = film(c) * mix(.24, 1., k_); gl_PointSize = max(1., size * pr * (.72 + .62 * r.y) * cam.z / gl_Position.w); big = gl_PointSize; }`;
const GRAIN_F = `flat in vec3 col; flat in float big; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float r = dot(q, q); if (big > 3.2 && r > 1.) discard; o = vec4(col * (big > 3.2 ? 1.12 + .30 * dot(q, vec2(-.6, -.6)) - .16 * r : 1.), 1.); }`;
/* grains in the air: soft, drawn out along their path, nearer ones out of focus */
const FLY_V = `${STATE}${DICE}${VIEW}${HUSH}${LIT}uniform highp sampler2D tR; uniform float pr, size, t; out vec2 q; flat out vec4 col; flat out float ratio;
void main(){ ivec2 i = cell(gl_InstanceID); vec4 a = exact(tA, i); vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; if (a.z <= 5.) { gl_Position = vec4(3., 3., 3., 1.); return; } vec4 b = texelFetch(tB, i, 0), c = texelFetch(tC, i, 0), r = dice(vec2(i) + 1.); vec4 h = textureLod(tR, inLand(a.xy), 0.);
  vec4 s = project(vec3(a.xy, a.z + h.y)), s2 = project(vec3(a.xy - b.xy * .021, a.z + h.y)); vec2 half_ = win * .5, e = (s.xy / s.w - s2.xy / s2.w) * half_; float L = length(e); vec2 x = L > .05 ? e / L : vec2(1., 0.), y = vec2(-x.y, x.x);
  float near = cam.z / s.w, blur = .35 + min(pow(a.z / 92., 2.) * 1.5, 8. + 7. * r.z), w = size * (.30 + .30 * r.y) * near + blur * .5, len = w + min(L, 46.) * .5; ratio = len / w; q = k; vec2 off = (x * k.x * len + y * k.y * w); gl_Position = vec4((s.xy / s.w * half_ - x * min(L, 46.) * .5 + off) / half_ * s.w, s.z, s.w);
  vec3 alb = pow(c.rgb, vec3(2.2)) * (.7 + .6 * r.w); float hot = b.z; vec3 glow = mix(mix(vec3(1., .52, .22), vec3(1., .16, .26), smoothstep(.12, .42, hot)), vec3(.42, .16, 1.), smoothstep(.40, .85, hot));
  vec3 lit = alb * vec3(1., .72, .44) * (.30 + .55 * r.x) * (.3 + .8 * pool(a.xy, win)) + glow * (.05 + .62 * hot) * (.35 + r.x); float al = clamp(size * .62 / (w * (1. + min(L, 46.) * .030 / w)), .05, .95) * smoothstep(5., 9., a.z); float k_ = free_(s, b.w, r.z); col = vec4(film(lit) * mix(.20, 1., k_), al * mix(.24, 1., k_) * step((1. - k_) * .80, r.w)); }`;
const FLY_F = `in vec2 q; flat in vec4 col; flat in float ratio; void main(){ vec2 p = q; p.x = max(abs(p.x) * ratio - (ratio - 1.), 0.); float r = dot(p, p); float a = col.a * smoothstep(1., .25, r); if (a < .004) discard; o = vec4(col.rgb * a, a * .86); }`;

/* ---------------------------------------------------------------- maps: how much sand belongs where */
/** Distance of every inside cell to the nearest outside cell (Felzenszwalb and Huttenlocher, two passes). */
function* depthOf(inside, w, h) {
  const INF = 1e9, f = new Float32Array(w * h), n = Math.max(w, h), v = new Int32Array(n), z = new Float32Array(n + 1), g = new Float32Array(n);
  for (let i = 0; i < f.length; i++) f[i] = inside[i] ? INF : 0;
  const line = (at, step, len) => { let k = 0; for (let i = 0; i < len; i++) g[i] = f[at + i * step]; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 1; q < len; q++) { let s; do { const r = v[k]; s = (g[q] + q * q - g[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k >= 0); k++; v[k] = q; z[k] = s; z[k + 1] = INF; } k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const r = v[k]; f[at + q * step] = (q - r) * (q - r) + g[r]; } };
  for (let x = 0; x < w; x++) { line(x, w, h); if (x % 80 === 79) yield; } yield; for (let y = 0; y < h; y++) { line(y * w, 1, w); if (y % 60 === 59) yield; } for (let i = 0; i < f.length; i++) f[i] = Math.sqrt(f[i]); return f;
}
/** Three box blurs, close enough to a Gaussian. */
function* blur(src, w, h, r) {
  let a = src; const b = new Float32Array(w * h), c = new Float32Array(w * h); r = Math.max(1, Math.round(r));
  const run = (s, d, n, m, at, step) => { const k = 1 / (2 * r + 1); for (let j = 0; j < m; j++) { const o = j * at; let sum = 0; for (let i = -r; i <= r; i++) sum += s[o + clamp(i, 0, n - 1) * step]; for (let i = 0; i < n; i++) { d[o + i * step] = sum * k; sum += s[o + Math.min(n - 1, i + r + 1) * step] - s[o + Math.max(0, i - r) * step]; } } };
  for (let i = 0; i < 3; i++) { run(a, b, w, h, w, 1); yield; run(b, c, h, w, 1, w); a = c; yield; } return a;
}
const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true }); };
/** A shape with soft edges: painted small, blurred by hand and enlarged. Quick, and it needs no canvas filter, which Safari does not have. */
function* soft(c, px, k, [R, G, B, A], shape) {
  const w = Math.ceil(c.canvas.width / k), h = Math.ceil(c.canvas.height / k), s = sheet(w, h), t = c.getTransform(); s.setTransform(t.a / k, t.b / k, t.c / k, t.d / k, t.e / k, t.f / k); s.lineCap = 'round'; s.fillStyle = s.strokeStyle = '#fff'; shape(s);
  const im = s.getImageData(0, 0, w, h), q = im.data, a = new Float32Array(w * h); for (let i = 0; i < a.length; i++) a[i] = q[i * 4 + 3] * A;
  const b = yield* blur(a, w, h, (Math.sqrt(4 * (px / k) ** 2 + 1) - 1) / 2); for (let i = 0, j = 0; i < b.length; i++, j += 4) { q[j] = R; q[j + 1] = G; q[j + 2] = B; q[j + 3] = b[i]; }
  s.putImageData(im, 0, 0); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(s.canvas, 0, 0, w * k, h * k); c.restore();
}

/** A word, set in our own block letters and heaped up like a dune: the further from the edge, the higher. */
function* wordMap(text, room) {
  const say = text.toUpperCase().replace(/\s+/g, ' ').trim() || 'RAY', pen = sheet(8, 8), face = '900 140px "Schibsted Grotesk", sans-serif'; pen.font = face;
  const set = (s) => { let x = 0; const items = []; let old = ''; for (const ch of s) { const g = GLYPHS[ch]; if (old) x += /AY|YA|AV|VA|AT|TA|AW|WA/.test(old + ch) ? -30 : 11; const w = g ? g.w : pen.measureText(ch).width; items.push({ ch, x, d: g?.d }); x += w; old = ch; } return { items, w: x }; };
  let rows = [set(say)], best = 0; const fit = (rs) => Math.min(room.w / Math.max(...rs.map((r) => r.w)), room.h / (rs.length * 100 + (rs.length - 1) * 18)); best = fit(rows);
  const cut = say.split(' '); for (let i = 1; i < cut.length; i++) { const two = [set(cut.slice(0, i).join(' ')), set(cut.slice(i).join(' '))], k = fit(two); if (k > best * 1.08) { best = k; rows = two; } }
  const k = best, wide = Math.max(...rows.map((r) => r.w)) * k, high = (rows.length * 100 + (rows.length - 1) * 18) * k, pad = 10, cell = Math.max(1, Math.sqrt((wide + 20) * (high + 20) / 210000)), w = Math.ceil((wide + pad * 2) / cell), h = Math.ceil((high + pad * 2) / cell);
  const c = sheet(w, h); c.scale(1 / cell, 1 / cell); c.translate(pad, pad); c.fillStyle = '#fff';
  rows.forEach((r, j) => { for (const it of r.items) { c.save(); c.translate((wide - r.w * k) / 2 + it.x * k, j * 118 * k); c.scale(k, k); if (it.d) c.fill(new Path2D(it.d)); else if (it.ch !== ' ') { c.font = face; c.fillText(it.ch, 0, 100); } c.restore(); } });
  const px = c.getImageData(0, 0, w, h).data, on = new Uint8Array(w * h); for (let i = 0; i < on.length; i++) on[i] = px[i * 4 + 3] > 127;
  yield; const d = yield* depthOf(on, w, h), map = new Float32Array(w * h), cap = Math.min(33, 13 + k * 8); yield; for (let y = 0, i = 0; y < h; y++) { if (y % 40 === 39) yield; for (let x = 0; x < w; x++, i++) if (on[i]) { const X = x * cell, Y = y * cell; map[i] = cap * (1 - Math.exp(-(d[i] * cell) * 0.66 / cap)) * (1 + 0.15 * smooth(6, 30, d[i] * cell) * Math.sin((Y * 0.80 + X * 0.42 + 13 * Math.sin(X * 0.019 + 1) + 8 * Math.sin(Y * 0.027 + X * 0.011)) * 0.235)); } }
  return { map, w, h, wide: wide + pad * 2, high: high + pad * 2, tint: null, relief: 1, loose: null };
}

/** Paint a picture, a few milliseconds at a time, and turn it into a map: brightness says how much sand, the colours tint it. */
function* paint(pic) { pic.going ||= steps(pic); while (!pic.map && !pic.going.next().done) yield; }
function* steps(pic) {
  const { w, h } = pic, c = sheet(w, h); c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
  if (pic.draw) for (const _ of pic.draw(c, w, h, rng(pic.seed || 5))) { c.getImageData(0, 0, 1, 1); yield; } else c.drawImage(pic.image, 0, 0, w, h);
  yield; const px = c.getImageData(0, 0, w, h).data, map = new Float32Array(w * h); yield; let lo = 0, hi = 1;
  if (pic.image) { const n = new Uint32Array(256); for (let i = 0; i < px.length; i += 16) n[(px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) | 0]++; const all = px.length / 16; let s = 0, k = 0; while ((s += n[k]) < all * 0.05 && k < 200) k++; lo = k / 255; s = 0; k = 255; while ((s += n[k]) < all * 0.03 && k > 60) k--; hi = Math.max(k / 255, lo + 0.2); }
  const curve_ = new Float32Array(256); for (let i = 6; i < 256; i++) curve_[i] = (i / 255) ** (pic.gamma || 1.9);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      const j = i * 4, R = px[j], G = px[j + 1], B = px[j + 2]; let v = Math.max(R, G, B);
      if (pic.image) { const e = Math.hypot(Math.max(0, Math.abs(x / w - 0.5) * 2 - 0.8), Math.max(0, Math.abs(y / h - 0.5) * 2 - 0.8)) / 0.2; v = 255 * clamp(((R * 0.3 + G * 0.59 + B * 0.11) / 255 - lo) / (hi - lo)) * (1 - smooth(0.2, 1, e)); }
      map[i] = curve_[v | 0];
    }
    if (y % 40 === 39) yield;
  }
  pic.tint = px; pic.map = map;
}
const placed = (pic, room) => { const { w, h } = pic, k = Math.min(room.w * (pic.wide || 1) / w, room.h * (pic.tall || 1) / h); return { map: pic.map, w, h, wide: w * k, high: h * k, tint: pic.tint, relief: pic.relief || 4, loose: pic.loose, keep: pic }; };
/** any photograph, from the list above or from the visitor's own device */
const photo = (image, name = 'Your photo') => { const k = Math.min(1, 900 / Math.max(image.width, image.height)); return { name, image, w: Math.max(8, Math.round(image.width * k)), h: Math.max(8, Math.round(image.height * k)), wide: 1.05, tall: 1.42, relief: 3, gamma: 1.35 }; };

/* ---------------------------------------------------------------- pictures, drawn by code */
const curve = (c, pts) => { c.beginPath(); c.moveTo(...pts[0]); for (let i = 1; i < pts.length; i += 3) c.bezierCurveTo(...pts[i], ...pts[i + 1], ...pts[i + 2]); };
const bez = (a, b, c, d, t) => { const s = 1 - t; return [s * s * s * a[0] + 3 * s * s * t * b[0] + 3 * s * t * t * c[0] + t * t * t * d[0], s * s * s * a[1] + 3 * s * s * t * b[1] + 3 * s * t * t * c[1] + t * t * t * d[1]]; };
/** a hair: thick at the root, thin at the tip */
const hair = (c, x, y, mx, my, ex, ey, w) => { const L = Math.hypot(ex - x, ey - y) || 1, nx = -(ey - y) / L * w / 2, ny = (ex - x) / L * w / 2; c.beginPath(); c.moveTo(x + nx, y + ny); c.quadraticCurveTo(mx + nx * 0.7, my + ny * 0.7, ex, ey); c.quadraticCurveTo(mx - nx * 0.7, my - ny * 0.7, x - nx, y - ny); c.fill(); };
/** let a picture run out softly towards its frame */
const fade = (c, w, h, x, y, rx, ry, from = 0.72) => { c.save(); c.globalCompositeOperation = 'multiply'; c.translate(x * w, y * h); c.scale(rx * w, ry * h); const g = c.createRadialGradient(0, 0, from, 0, 0, 1); g.addColorStop(0, '#fff'); g.addColorStop(1, '#000'); c.fillStyle = g; c.fillRect(-9, -9, 18, 18); c.restore(); };

function* eye(c, w, h, r) {
  const L = [118, 352], R = [886, 296], up = [L, [246, 118], [640, 62], R], lo = [R, [752, 468], [366, 506], L], ix = 506, iy = 288, ir = 158, all = () => { c.beginPath(); c.moveTo(...L); c.bezierCurveTo(...up[1], ...up[2], ...R); c.bezierCurveTo(...lo[1], ...lo[2], ...L); };
  /* skin, only as much as the light catches */
  let g = c.createRadialGradient(505, 300, 60, 505, 300, 520); g.addColorStop(0, 'rgba(232,142,84,.62)'); g.addColorStop(0.55, 'rgba(196,92,62,.34)'); g.addColorStop(1, 'rgba(150,50,60,0)'); c.save(); c.translate(0, 70); c.scale(1, 0.72); c.fillStyle = g; c.fillRect(0, -200, w, h * 2); c.restore();
  c.lineCap = 'round'; yield; for (const [ink, wide, pts] of [[[0, 0, 0, 0.75], 30, [[150, 262], [300, 44], [664, 8], [900, 226]]], [[255, 196, 140, 0.75], 17, [[160, 232], [300, 14], [664, -18], [908, 196]]], [[255, 190, 140, 0.5], 12, [[210, 470], [380, 574], [700, 546], [868, 372]]]]) { yield* soft(c, 9, 4, ink, (s) => { s.lineWidth = wide; curve(s, pts); s.stroke(); }); yield; }
  yield; /* the ball */
  c.save(); all(); c.clip(); g = c.createRadialGradient(500, 300, 90, 500, 300, 400); g.addColorStop(0, '#d8cbcd'); g.addColorStop(0.45, '#b59cab'); g.addColorStop(1, '#4a2f49'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  g = c.createRadialGradient(148, 352, 4, 160, 350, 70); g.addColorStop(0, 'rgba(255,120,110,1)'); g.addColorStop(1, 'rgba(255,120,110,0)'); c.fillStyle = g; c.fillRect(60, 250, 220, 200);
  g = c.createRadialGradient(ix, iy, 0, ix, iy, ir + 8); g.addColorStop(0, '#000'); g.addColorStop(0.38, '#04100f'); g.addColorStop(0.44, '#7d4a08'); g.addColorStop(0.58, '#1a7f74'); g.addColorStop(0.84, '#0c5f86'); g.addColorStop(0.95, '#041a2c'); g.addColorStop(1, 'rgba(4,16,28,0)'); c.fillStyle = g; c.beginPath(); c.arc(ix, iy, ir + 8, 0, TAU); c.fill();
  c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 420; i++) { const a = r() * TAU, s = 64 + r() * 26, e = 104 + r() * 46, j = (r() - 0.5) * 0.10, warm = r() < 0.42 - (s - 64) * 0.004; c.strokeStyle = warm ? `rgba(255,${170 + r() * 60 | 0},60,${0.16 + r() * 0.5})` : `rgba(${50 + r() * 90 | 0},${200 + r() * 55 | 0},${200 + r() * 55 | 0},${0.12 + r() * 0.5})`; c.lineWidth = 0.8 + r() * 2.4; c.beginPath(); c.moveTo(ix + Math.cos(a) * s, iy + Math.sin(a) * s); c.quadraticCurveTo(ix + Math.cos(a + j) * (s + e) / 2, iy + Math.sin(a + j) * (s + e) / 2, ix + Math.cos(a + j * 0.4) * (warm ? e - 20 : e), iy + Math.sin(a + j * 0.4) * (warm ? e - 20 : e)); c.stroke(); if (i % 30 === 29) yield; }
  g = c.createRadialGradient(ix + 30, iy + 74, 6, ix + 20, iy + 40, 126); g.addColorStop(0, 'rgba(120,255,225,.5)'); g.addColorStop(1, 'rgba(60,220,220,0)'); c.fillStyle = g; c.beginPath(); c.arc(ix, iy, ir - 8, 0, TAU); c.fill(); c.globalCompositeOperation = 'source-over';
  c.fillStyle = '#000'; c.beginPath(); c.arc(ix, iy, 61, 0, TAU); c.fill();
  g = c.createLinearGradient(0, 118, 0, 236); g.addColorStop(0, 'rgba(0,0,0,.92)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, 300);
  c.fillStyle = '#fff'; c.beginPath(); c.ellipse(ix - 54, iy - 52, 25, 33, 0.5, 0, TAU); c.fill(); c.globalAlpha = 0.55; c.beginPath(); c.ellipse(ix + 58, iy + 62, 11, 15, 0.5, 0, TAU); c.fill(); c.globalAlpha = 1; c.restore();
  yield; /* rims and lashes */
  c.strokeStyle = 'rgba(255,186,160,.95)'; c.lineWidth = 6; curve(c, lo); c.stroke(); c.strokeStyle = '#000'; c.lineWidth = 15; curve(c, up); c.stroke(); c.strokeStyle = 'rgba(255,170,110,.9)'; c.lineWidth = 4; c.save(); c.translate(0, -10); curve(c, up); c.stroke(); c.restore(); yield;
  for (let i = 0; i < 58; i++) { const t = 0.05 + 0.93 * (i + r() * 0.7) / 58, [x, y] = bez(...up, t), a = lerp(-2.28, -0.52, t) + (r() - 0.5) * 0.24, l = (54 + 84 * Math.sin(Math.PI * Math.min(1, t * 1.04)) ** 0.7) * (0.76 + r() * 0.42) * (t > 0.6 ? 1.16 : 1); c.fillStyle = `rgba(255,${196 + r() * 40 | 0},${118 + r() * 60 | 0},${0.7 + r() * 0.3})`; hair(c, x, y - 4, x + Math.cos(a) * l * 0.55, y + Math.sin(a) * l * 0.30, x + Math.cos(a) * l * 0.86, y + Math.sin(a) * l, 6.4); }
  yield; for (let i = 0; i < 34; i++) { const t = 0.05 + 0.86 * (i + r() * 0.7) / 34, [x, y] = bez(...lo, t), a = lerp(0.62, 2.20, t) + (r() - 0.5) * 0.3, l = 24 + 30 * r(); c.fillStyle = `rgba(255,190,130,${0.4 + r() * 0.4})`; hair(c, x, y + 3, x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.35, x + Math.cos(a) * l * 0.8, y + Math.sin(a) * l, 3.6); }
  fade(c, w, h, 0.505, 0.5, 0.50, 0.53);
}

function* manta(c, w, h, r) {
  const wing = (s) => { c.beginPath(); c.moveTo(0, -122); c.bezierCurveTo(s * 20, -124, s * 38, -122, s * 48, -128); c.bezierCurveTo(s * 40, -160, s * 40, -196, s * 62, -214); c.bezierCurveTo(s * 82, -196, s * 92, -160, s * 92, -124); c.bezierCurveTo(s * 200, -128, s * 352, -76, s * 482, 66); c.bezierCurveTo(s * 372, 32, s * 236, 74, s * 128, 170); c.bezierCurveTo(s * 96, 198, s * 48, 206, s * 18, 212); c.lineTo(0, 216); c.closePath(); };
  c.save(); c.translate(500, 312); c.rotate(-0.24);
  /* tail */
  c.strokeStyle = '#8fc4ff'; c.lineCap = 'round'; for (let i = 0; i < 60; i++) { const t = i / 60, t2 = (i + 1) / 60, X = (q) => -90 * Math.sin(q * 2.2) * q, Y = (q) => 200 + q * 150; c.lineWidth = 9 * (1 - t) + 1.6; c.globalAlpha = 1 - t * 0.6; c.beginPath(); c.moveTo(X(t), Y(t)); c.lineTo(X(t2), Y(t2)); c.stroke(); } c.globalAlpha = 1;
  for (const s of [-1, 1]) {
    c.save(); wing(s); c.clip();
    let g = c.createLinearGradient(0, -140, 0, 200); g.addColorStop(0, '#3f7fd0'); g.addColorStop(0.45, '#2a55a8'); g.addColorStop(1, '#1c2f74'); c.fillStyle = g; c.fillRect(-600, -300, 1200, 700);
    g = c.createRadialGradient(s * 60, 20, 10, s * 60, 20, 210); g.addColorStop(0, 'rgba(8,16,52,.9)'); g.addColorStop(1, 'rgba(8,16,52,0)'); c.fillStyle = g; c.fillRect(-600, -300, 1200, 700);
    yield; yield* soft(c, 12, 5, [226, 240, 255, 0.96], (q) => { q.beginPath(); q.moveTo(s * 66, -104); q.bezierCurveTo(s * 130, -112, s * 226, -84, s * 292, -30); q.bezierCurveTo(s * 220, -44, s * 150, -46, s * 106, -20); q.bezierCurveTo(s * 100, -56, s * 84, -84, s * 66, -104); q.fill(); });
    yield; c.lineCap = 'round'; for (let i = 0; i < 74; i++) { const t = (i + r()) / 74, a = lerp(-0.42, 0.98, t), L = lerp(470, 150, t ** 0.7); c.strokeStyle = `rgba(${130 + r() * 90 | 0},${190 + r() * 60 | 0},255,${0.08 + r() * 0.22})`; c.lineWidth = 1 + r() * 2.6; c.beginPath(); c.moveTo(s * (90 + r() * 60), -40 + t * 130); c.quadraticCurveTo(s * (120 + Math.cos(a) * L * 0.5), -50 + Math.sin(a) * L * 0.40 + t * 90, s * (60 + Math.cos(a) * L), -40 + Math.sin(a) * L * 0.62 + t * 96); c.stroke(); }
    c.restore();
    yield; /* light along the front edge, less along the back */
    c.save(); wing(s); c.clip(); yield* soft(c, 5, 2, [190, 228, 255, 0.95], (q) => { q.lineWidth = 26; q.beginPath(); q.moveTo(s * 48, -128); q.bezierCurveTo(s * 40, -160, s * 40, -196, s * 62, -214); q.bezierCurveTo(s * 82, -196, s * 92, -160, s * 92, -124); q.bezierCurveTo(s * 200, -128, s * 352, -76, s * 482, 66); q.stroke(); }); yield; yield* soft(c, 5, 2, [120, 170, 255, 0.8], (q) => { q.lineWidth = 9; q.beginPath(); q.moveTo(s * 482, 66); q.bezierCurveTo(s * 372, 32, s * 236, 74, s * 128, 170); q.bezierCurveTo(s * 96, 198, s * 48, 206, s * 18, 212); q.stroke(); }); c.restore(); yield;
    c.fillStyle = '#fff'; c.beginPath(); c.arc(s * 94, -112, 7, 0, TAU); c.fill(); for (let i = 0; i < 30; i++) { const x = 30 + r() * 230, y = -20 + r() * 130 - x * 0.10; c.fillStyle = `rgba(200,228,255,${0.35 + r() * 0.6})`; c.beginPath(); c.arc(s * x, y, 1.6 + r() * 4, 0, TAU); c.fill(); }
  }
  yield; yield* soft(c, 9, 4, [164, 208, 255, 0.75], (q) => { const g = q.createLinearGradient(-26, 0, 26, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.45, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = g; q.beginPath(); q.ellipse(0, 52, 17, 150, 0, 0, TAU); q.fill(); }); c.restore();
}

function* prism(c, w, h, r) {
  const A = [600, 48], B = [404, 448], C = [796, 448], left = (y) => 404 + (448 - y) / 400 * 196, right = (y) => 600 + (y - 48) / 400 * 196; c.lineJoin = 'round';
  /* white light in */
  let g = c.createLinearGradient(0, 0, 500, 0); g.addColorStop(0, 'rgba(255,248,230,0)'); g.addColorStop(0.10, 'rgba(255,248,230,.85)'); g.addColorStop(1, '#fffaf0'); c.fillStyle = g; c.beginPath(); c.moveTo(0, 392); c.lineTo(left(268), 268); c.lineTo(left(286), 286); c.lineTo(0, 412); c.fill();
  yield; /* glass */
  c.save(); c.beginPath(); c.moveTo(...A); c.lineTo(...B); c.lineTo(...C); c.closePath(); c.save(); c.clip(); g = c.createLinearGradient(404, 0, 796, 0); g.addColorStop(0, 'rgba(150,170,255,.30)'); g.addColorStop(0.5, 'rgba(110,120,220,.12)'); g.addColorStop(1, 'rgba(160,180,255,.36)'); c.fillStyle = g; c.fillRect(400, 0, 400, 460);
  g = c.createLinearGradient(0, 300, 0, 450); g.addColorStop(0, 'rgba(190,200,255,0)'); g.addColorStop(1, 'rgba(200,214,255,.42)'); c.fillStyle = g; c.fillRect(400, 300, 400, 150);
  yield; const N_ = 90, hue = (t) => lerp(0, 276, t ** 0.92); c.globalCompositeOperation = 'lighter'; for (let i = 0; i < N_; i++) { const t = i / N_, y0 = 268 + 18 * t, y1 = lerp(216, 272, t); c.fillStyle = `hsla(${hue(t)},60%,${lerp(62, 70, t)}%,.10)`; c.beginPath(); c.moveTo(left(268), 268); c.lineTo(right(y1), y1); c.lineTo(right(y1 + 9), y1 + 9); c.lineTo(left(286), 286); c.fill(); } c.restore();
  c.globalCompositeOperation = 'source-over'; c.beginPath(); c.moveTo(...A); c.lineTo(...B); c.lineTo(...C); c.closePath(); c.strokeStyle = '#e6ecff'; c.lineWidth = 10; c.stroke(); c.strokeStyle = 'rgba(190,205,255,.55)'; c.lineWidth = 3; c.beginPath(); c.moveTo(600, 86); c.lineTo(436, 428); c.lineTo(764, 428); c.closePath(); c.stroke(); c.restore();
  /* colours out */
  for (let i = 0; i < 160; i++) { if (i % 10 === 0) yield; const t = i / 160, t2 = (i + 1.6) / 160, y1 = lerp(216, 272, t), y2 = lerp(216, 272, t2), e1 = lerp(262, 520, t), e2 = lerp(262, 520, t2); g = c.createLinearGradient(680, 0, w, 0); const l = lerp(56, 64, t); g.addColorStop(0, `hsla(${hue(t)},96%,${l + 8}%,1)`); g.addColorStop(0.72, `hsla(${hue(t)},96%,${l}%,.95)`); g.addColorStop(1, `hsla(${hue(t)},96%,${l}%,0)`); c.fillStyle = g; c.beginPath(); c.moveTo(right(y1) + 5, y1); c.lineTo(w, e1); c.lineTo(w, e2); c.lineTo(right(y2) + 5, y2); c.fill(); }
}

/* A head in profile, eyes closed, the hair carried off by the wind. The skin is built like the relief on a coin:
   a silhouette puffed up to a soft height map, some forty bumps and hollows for the features, one warm lamp and one cold one. */
function* face(c, w, h, r) {
  const S = 0.85, OX = 120, OY = 88, put = (q) => { q.translate(OX, OY); q.scale(S, S); };
  const outline = (q) => { q.beginPath(); q.moveTo(352, 118); q.bezierCurveTo(300, 152, 264, 214, 258, 282); q.bezierCurveTo(256, 304, 259, 322, 266, 342); q.bezierCurveTo(264, 372, 234, 424, 208, 462); q.bezierCurveTo(197, 479, 196, 494, 209, 501); q.bezierCurveTo(222, 507, 240, 508, 248, 521); q.bezierCurveTo(250, 535, 242, 546, 232, 557); q.bezierCurveTo(222, 567, 221, 578, 229, 584); q.bezierCurveTo(235, 588, 241, 590, 246, 592); q.bezierCurveTo(236, 597, 228, 604, 230, 616); q.bezierCurveTo(232, 628, 249, 632, 253, 644); q.bezierCurveTo(253, 658, 241, 668, 241, 688); q.bezierCurveTo(241, 716, 264, 737, 298, 737); q.bezierCurveTo(342, 737, 384, 722, 420, 694); q.bezierCurveTo(438, 748, 436, 806, 408, 900); q.lineTo(700, 900); q.bezierCurveTo(660, 820, 646, 740, 674, 668); q.bezierCurveTo(740, 600, 772, 480, 744, 360); q.bezierCurveTo(712, 196, 580, 96, 452, 92); q.bezierCurveTo(410, 92, 376, 104, 352, 118); q.closePath(); };
  const k = 2, W = w / k, H = h / k, m = sheet(W, H); m.scale(1 / k, 1 / k); put(m); m.fillStyle = '#fff'; outline(m); m.fill(); const px = m.getImageData(0, 0, W, H).data, on = new Uint8Array(W * H); for (let i = 0; i < on.length; i++) on[i] = px[i * 4 + 3] > 127; yield;
  const d = yield* depthOf(on, W, H), z = new Float32Array(W * H), puff = 62 * S; for (let i = 0; i < z.length; i++) z[i] = on[i] ? puff * Math.sqrt(1 - (1 - Math.min(1, d[i] * k / (150 * S))) ** 2) : 0; yield;
  /* x, y, two radii, turn, height */
  const lumps = [[222, 482, 19, 17, 0, 10], [246, 489, 15, 15, 0, 11], [229, 500, 10, 5, 0.1, -12], [262, 478, 13, 34, 0.42, -9], [290, 366, 38, 24, 0.05, -21], [300, 378, 23, 17, 0.05, 17], [286, 316, 50, 13, -0.16, 8], [352, 468, 70, 46, 0.45, 12], [352, 572, 54, 58, 0.1, -7], [290, 593, 10, 10, 0, -9], [250, 572, 26, 10, 0.16, 8], [252, 611, 24, 11, -0.10, 9], [264, 593, 26, 4.2, 0.02, -12], [268, 700, 34, 28, 0, 10], [262, 646, 26, 9, 0.12, -8], [398, 648, 96, 30, -0.44, 12], [440, 752, 92, 40, -0.42, -34], [252, 540, 9, 20, 0.3, -5], [330, 236, 90, 74, 0, 7]];
  for (const [X, Y, a, b, t, A] of lumps) { if (a * b > 1200) yield; const co = Math.cos(t), si = Math.sin(t), x0 = (X * S + OX) / k, y0 = (Y * S + OY) / k, R = Math.max(a, b) * S * 2.4 / k; for (let y = Math.max(0, y0 - R | 0); y < Math.min(H, y0 + R); y++) for (let x = Math.max(0, x0 - R | 0); x < Math.min(W, x0 + R); x++) { const i = y * W + x; if (!on[i]) continue; const u = ((x - x0) * co + (y - y0) * si) * k / (a * S), v = (-(x - x0) * si + (y - y0) * co) * k / (b * S); z[i] += A * S * Math.exp(-(u * u + v * v) * 0.9); } } yield;
  const s = yield* blur(z, W, H, 1.4), im = m.createImageData(W, H), q = im.data, norm = (a) => { const l = Math.hypot(...a); return a.map((e) => e / l); }, L1 = norm([-0.84, -0.36, 0.34]), L2 = norm([0.80, 0.30, 0.10]); yield;
  for (let y = 1; y < H - 1; y++) { if (y % 60 === 59) yield; for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (!on[i]) continue; const gx = (s[i + 1] - s[i - 1]) / (2 * k) * 1.55, gy = (s[i + W] - s[i - W]) / (2 * k) * 1.55, l = 1 / Math.hypot(gx, gy, 1), a = Math.max(0, (-gx * L1[0] - gy * L1[1] + L1[2]) * l), b = Math.max(0, (-gx * L2[0] - gy * L2[1] + L2[2]) * l), e = a ** 1.5 * 1.16, f = b ** 1.5 * 0.9, j = i * 4; q[j] = 255 * Math.min(1, e + f * 0.44 + 0.05); q[j + 1] = 255 * Math.min(1, e * 0.71 + f * 0.30 + 0.03); q[j + 2] = 255 * Math.min(1, e * 0.45 + f + 0.08); q[j + 3] = 255; } }
  m.setTransform(1, 0, 0, 1, 0, 0); m.putImageData(im, 0, 0); c.drawImage(m.canvas, 0, 0, w, h); yield;
  c.save(); put(c); c.lineCap = 'round'; c.save(); outline(c); c.clip();
  /* the closed lid, its lashes, the brow, the mouth */
  c.strokeStyle = 'rgba(20,8,20,.95)'; c.lineWidth = 7; c.beginPath(); c.moveTo(265, 384); c.quadraticCurveTo(290, 409, 330, 390); c.stroke(); c.lineWidth = 4.6; for (let i = 0; i < 11; i++) { const t = i / 10, x = lerp(266, 322, t), y = 385 + 25 * 4 * t * (1 - t) * 0.48; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x - 6, y + 13, x - 17 + 12 * t, y + 21 - 5 * t); c.stroke(); }
  for (let i = 0; i < 40; i++) { const t = i / 40, x = 262 + 88 * t, y = 334 - 22 * Math.sin(t * 2.3) + 5 * r(); c.strokeStyle = `rgba(30,12,24,${0.5 + 0.5 * r()})`; c.lineWidth = 4.4 * (1 - t * 0.6); c.beginPath(); c.moveTo(x, y + 7); c.lineTo(x + 16 + 7 * r(), y - 4 - 3 * r()); c.stroke(); }
  c.strokeStyle = 'rgba(40,8,18,.85)'; c.lineWidth = 5; c.beginPath(); c.moveTo(240, 592); c.quadraticCurveTo(262, 588, 290, 596); c.stroke();
  /* the neck runs out into the dark */
  let g = c.createLinearGradient(0, 730, 0, 880); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000'); c.fillStyle = g; c.fillRect(0, 730, 1000, 200);
  yield; yield* soft(c, 10, 4, [8, 3, 16, 0.92], (q) => { q.beginPath(); q.moveTo(346, 90); q.bezierCurveTo(404, 176, 428, 250, 430, 330); q.bezierCurveTo(432, 410, 470, 450, 486, 520); q.bezierCurveTo(500, 600, 560, 660, 700, 720); q.lineTo(900, 700); q.lineTo(900, 0); q.lineTo(346, 0); q.fill(); }); c.restore(); yield;
  /* hair: every strand is walked step by step through the same wind */
  const line = [[352, 116], [404, 168], [426, 246], [428, 326], [430, 398], [466, 438], [482, 506], [498, 586], [560, 640], [652, 700]], at = (t) => { const j = Math.min(2, (t * 3) | 0), b = line.slice(j * 3, j * 3 + 4); return bez(...b, t * 3 - j); }, n1 = (x) => 0.5 + 0.5 * Math.sin(x * 1.7 + 2.1 * Math.sin(x * 0.61 + 0.7) + 1.3 * Math.sin(x * 2.3));
  for (let i = 0; i < 1500; i++) {
    const t = Math.min(1, (i % 500 + r()) / 500), far = i < 500 ? 0 : i < 1000 ? 1 : 2; let [x, y] = at(t); if (far) { x += 60 * far * r() + 20; y -= (26 + 40 * r()) * far * (1 - t) * smooth(0, 0.24, t) - 10; }
    const lock = n1(t * 46 + far * 9), L = (420 + 520 * n1(t * 13 + 3) * (0.6 + 0.4 * r())) * (1 - 0.12 * far), a0 = lerp(-0.92, 0.42, t ** 0.8), a1 = lerp(0.20, -0.16, t), phase = t * 5.2, shine = 0.20 + 0.80 * lock ** 2, wide = 1.2 + 2.8 * r(); let ox = x, oy = y;
    for (let s = 0; s < L; s += 15) {
      const u = s / L, bend = smooth(0, 300, s), ang = lerp(a0, a1, bend) + bend * (0.40 * Math.sin(s * 0.0105 - phase) + 0.16 * Math.sin(s * 0.023 - phase * 2.3)) + (r() - 0.5) * 0.05; x += Math.cos(ang) * 15; y += Math.sin(ang) * 15;
      const v = u * 0.75 + 0.25 * smooth(380, 1150, x), sheen = Math.abs(Math.cos(ang + 0.55)) ** 5, b = shine * (0.34 + 0.66 * sheen) * (1 - smooth(0.55, 1, u) * 0.75), R = v < 0.35 ? lerp(255, 255, v / 0.35) : v < 0.7 ? lerp(255, 206, (v - 0.35) / 0.35) : lerp(206, 96, (v - 0.7) / 0.3), G = v < 0.35 ? lerp(206, 128, v / 0.35) : v < 0.7 ? lerp(128, 92, (v - 0.35) / 0.35) : lerp(92, 140, (v - 0.7) / 0.3), B = v < 0.35 ? lerp(130, 96, v / 0.35) : v < 0.7 ? lerp(96, 214, (v - 0.35) / 0.35) : lerp(214, 255, (v - 0.7) / 0.3);
      c.strokeStyle = `rgba(${R | 0},${G | 0},${B | 0},${b.toFixed(3)})`; c.lineWidth = wide * (1 - 0.6 * u); c.beginPath(); c.moveTo(ox, oy); c.lineTo(x, y); c.stroke(); ox = x; oy = y;
    }
    if (i % 12 === 11) yield;
  }
  c.restore();
}

/* the list. A photograph works the same way: put it in assets/portray and add { name: 'Ray', src: '../assets/portray/ray.webp' } */
const PICTURES = [
  { name: 'Eye', w: 1000, h: 580, draw: eye, wide: 1.02, tall: 1.72, relief: 7, sway: 0,
    loose: (u, v) => { const x = (u - 0.506) * 1000, y = (v - 0.497) * 580; return 1 - smooth(150, 372, Math.hypot(x, y * 1.12)); }, live: (t, look) => [look.x * 0.062, look.y * 0.030] },
  { name: 'Manta', w: 1000, h: 640, draw: manta, wide: 1.05, tall: 1.75, relief: 8, gamma: 1.5, sway: 16,
    loose: (u, v) => { const x = (u - 0.5) * 1000, y = (v - 0.4875) * 640; return Math.min(1, Math.abs(x * 0.971 - y * 0.238) / 482) ** 1.7; }, live: (t) => [0, 0.045 * Math.sin(t * 1.7)] },
  { name: 'Prism', w: 1200, h: 560, draw: prism, wide: 1.32, tall: 1.6, relief: 6, gamma: 1.5 },
  { name: 'Face', w: 1300, h: 860, draw: face, wide: 1.3, tall: 2, relief: 3.2, gamma: 1.5 },
];

/* ---------------------------------------------------------------- the room */
start(() => {
  const { ui, sound, hint } = room();
  const stage = new Stage({ dpr: 2, budget: 3.4, min: 0.55 }), P = stage.pointer, gl = context(stage.canvas), rand = rng(20), rnd = (a, b) => a + (b - a) * rand();
  stage.canvas.setAttribute('role', 'img'); stage.canvas.setAttribute('aria-label', 'A dark violet table with a quarter of a million grains of golden sand on it. The grains lie in the shape of a word or a picture.');
  const P_ = { wind: new Program(gl, WIND), step: new Program(gl, STEP), heap: new Program(gl, HEAP_F, HEAP_V), smooth: new Program(gl, SMOOTH), relief: new Program(gl, RELIEF), table: new Program(gl, TABLE), grain: new Program(gl, GRAIN_F, GRAIN_V), fly: new Program(gl, FLY_F, FLY_V) };
  const none = gl.createVertexArray(), near = { filter: gl.NEAREST };
  /* two sets of state, three textures each */
  const set = () => { const A = texture(gl, null, { w: SIDE, h: SIDE, format: 'exact', ...near }), B = texture(gl, null, { w: SIDE, h: SIDE, format: 'rgba16f', ...near }), C = texture(gl, null, { w: SIDE, h: SIDE, format: 'rgba16f', ...near }), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); [A, B, C].forEach((x, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x.tex, 0)); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]); return { A, B, C, fb, w: SIDE, h: SIDE }; };
  let S = set(), S2 = set(), n = N; const tWind = target(gl, 160, 100, { format: 'rg16f' });
  const goal = new Float32Array(N * 4), tint = new Uint8Array(N * 4), tGoal = texture(gl, null, { w: SIDE, h: SIDE, format: 'rgba32f', ...near, data: goal }), tTint = texture(gl, null, { w: SIDE, h: SIDE, format: 'rgba8', ...near, data: tint });

  /* every grain has a fixed rank. Ranks run through a picture column by column, so neighbours stay neighbours on the way to the next one */
  const slot = new Uint32Array(N); for (let i = 0; i < N; i++) slot[i] = i; for (let i = N - 1; i > 0; i--) { const j = (rand() * (i + 1)) | 0, x = slot[i]; slot[i] = slot[j]; slot[j] = x; }
  const M = Math.floor(N * 0.963), sx = new Float32Array(M), sy = new Float32Array(M), sc = new Uint32Array(M), dust = new Float32Array((N - M) * 2); for (let i = 0; i < dust.length; i++) dust[i] = rand();
  const SAND = [[246, 190, 110], [246, 190, 110], [240, 176, 96], [252, 222, 166], [255, 236, 200], [226, 140, 74], [214, 104, 78], [120, 70, 54]], own = new Uint8Array(N); for (let i = 0; i < N; i++) own[i] = rand() < 0.94 ? (rand() * 7) | 0 : 7;

  const quiet = new Float32Array(16); let W = 1, H = 1, small = false, flat = false, label = [1, 1], land = [0, 0, 1, 1], cam = [1, 0, 1000, 0], tX, tX2, tR, per = 1, perTo = 1, box = null, now = null, sweep = [1, 0], turn = 0, change = 0, gale = 0;
  function* pour(m) {
    const { map, w, h } = m; let { sum, cx } = m.keep?.sums || {};
    if (!sum) { sum = new Float32Array(w * h); cx = new Float64Array(w + 1); for (let i = 0; i < w; i++) sum[i] = map[i]; for (let i = w; i < sum.length; i++) { sum[i] = sum[i - w] + map[i]; if (i % 180000 === 0) yield; } for (let x = 0, a = 0; x < w; x++) cx[x + 1] = a += sum[(h - 1) * w + x]; if (m.keep) m.keep.sums = { sum, cx }; yield; }
    const all = cx[w], kx = m.wide / w, ky = m.high / h, left = box.x - m.wide / 2, topY = box.y + m.high / 2, cols = Math.max(60, Math.round(Math.sqrt(M * m.wide / m.high))), each = Math.ceil(M / cols);
    for (let s = 0; s < M; s++) {
      const col = (s / each) | 0, a = (col + rand()) / cols * all; let lo = 0, hi = w; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cx[mid] <= a) lo = mid; else hi = mid; }
      const x = lo, b = ((s % each) + rand()) / each * sum[(h - 1) * w + x]; let l = -1, r = h - 1; while (r - l > 1) { const mid = (l + r) >> 1; if (sum[mid * w + x] < b) l = mid; else r = mid; }
      const i = r * w + x; sx[s] = left + (x + rand()) * kx; sy[s] = topY - (r + rand()) * ky; sc[s] = i; if (s % 8000 === 7999) yield;
    }
    for (let i = 0, j = 0; i < N; i++, j += 4) {
      if (i % 14000 === 13999) yield; let s = slot[i], c;
      if (s >= M) { const k = (s - M) * 2; const g = i % 10 < 3, turn_ = dust[k + 1] * TAU, far = dust[k] ** 0.72; let X = g ? land[0] + land[2] * dust[k + 1] : box.x + Math.cos(turn_) * far * W * 0.64; const Y = g ? land[1] + land[3] * dust[k] : box.y + Math.sin(turn_) * far * H * 0.66, v = (dust[k] * 7.13 + dust[k + 1] * 3.7) % 1; if (Math.hypot(Math.max(0, X + W / 2) / label[0], Math.max(0, Y + H / 2) / label[1]) < 0.72 + 0.7 * v) X = label[0] * 1.2 - W / 2 + ((v * 9.7 + dust[k]) % 1) * (W - label[0] * 1.2); goal[j] = X; goal[j + 1] = Y; goal[j + 2] = 0; goal[j + 3] = 1; c = SAND[own[i]]; tint[j] = c[0]; tint[j + 1] = c[1]; tint[j + 2] = c[2]; continue; }
      if (i % 9 === 0) s = (rand() * M) | 0; goal[j] = sx[s]; goal[j + 1] = sy[s]; goal[j + 3] = 0; const at = sc[s]; goal[j + 2] = m.loose ? m.loose((at % w) / w, ((at / w) | 0) / h) : 0; c = SAND[own[i]];
      if (m.tint) { const q = at * 4, v = Math.max(m.tint[q], m.tint[q + 1], m.tint[q + 2], 1), k = (0.62 + 0.38 * v / 255) * (0.84 + 0.16 * (own[i] / 7)) * 255 / v; tint[j] = Math.min(255, m.tint[q] * k); tint[j + 1] = Math.min(255, m.tint[q + 1] * k); tint[j + 2] = Math.min(255, m.tint[q + 2] * k); } else { tint[j] = c[0]; tint[j + 1] = c[1]; tint[j + 2] = c[2]; }
    }
    yield; perTo = m.relief * all * kx * ky / M; tGoal.update(goal, false); tTint.update(tint, false);
  }
  const roomFor = () => ({ w: small ? W * 0.90 : flat ? Math.min(W * 0.72, W - 236) : Math.min(W * 0.72, 1280), h: small ? H * 0.32 : H * 0.42 });
  /** Show a word ({ word }) or a picture ({ pic }). The sums take a few frames, so nothing ever stutters. */
  let job = null, ahead = null, rest = 0;
  /** go on with a piece of work for a few milliseconds; true when it is finished */
  const some = (it, ms, count) => { const t0 = performance.now(); for (let i = 1; ; i++) { if (it.next().done) return true; if (CAP ? i >= count : performance.now() - t0 > ms) return false; } };
  function* work(what, quiet) {
    let m; if (what.pic) { yield* paint(what.pic); m = placed(what.pic, roomFor()); } else m = yield* wordMap(what.word, roomFor()); yield; yield* pour(m); if (quiet) return;
    turn++; const a = [0.35, 2.75, -0.5, 3.6][turn % 4]; sweep = [Math.cos(a), Math.sin(a)]; change = 1; gale = calm() ? 0.25 : 1;
    if (sound.on) { sound.noise({ d: 1.7, a: 0.5, g: 0.10, f: 900, to: 3800, q: 0.7, wet: 0.35 }); sound.noise({ d: 1.4, a: 0.9, g: 0.05, f: 5200, to: 2600, q: 0.5, wet: 0.2 }); }
  }
  function show(what, quiet) { now = what; job = work(what, quiet); if (quiet) { for (const _ of job); job = null; } for (const b of buttons) b.setAttribute('aria-pressed', String(!!what.pic && b.pic === what.pic)); }

  /* ---- controls */
  const buttons = []; let typed = -1;
  const field = el('input', { type: 'text', className: 'sand-word', maxLength: 22, placeholder: 'Type a word', autocomplete: 'off', spellcheck: false, enterKeyHint: 'done', oninput: () => { typed = 0.14; }, onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') field.blur(); } }); field.setAttribute('aria-label', 'A word for the sand to write');
  const pick = (pic) => { field.value = ''; typed = -1; hold(); show({ pic }); };
  for (const pic of PICTURES) { const b = el('button', { className: 'chip', type: 'button', onclick: () => pic.w && pick(pic) }, pic.name); b.pic = pic; buttons.push(b); if (pic.src) loadImage(pic.src).then((im) => Object.assign(pic, { ...photo(im, pic.name), ...pic })); }
  /* the visitor's own photograph: read here, drawn here, sent nowhere */
  const own_ = el('button', { className: 'chip', type: 'button', onclick: () => file.click() }, 'Your photo'); buttons.push(own_);
  const take = async (f) => { if (!f || !f.type.startsWith('image/')) return; try { const im = await createImageBitmap(f, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(f)); own_.pic = photo(im); pick(own_.pic); } catch { own_.textContent = 'Try another photo'; } };
  const file = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { take(file.files[0]); file.value = ''; } }); addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => { e.preventDefault(); take(e.dataTransfer.files[0]); });
  ui.className = 'dock sand-dock'; ui.append(field, el('div', { className: 'sand-pics' }, ...buttons), file);
  const hold = () => { P.user = true; P.idle = 0; };
  addEventListener('keydown', (e) => { if (e.target.closest?.('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey || !/^[\p{L}\p{N}!?&]$/u.test(e.key)) return; field.focus(); });

  function build() {
    const w = stage.w, h = stage.h; if (w === W && Math.abs(h - H) < (small ? 130 : 1)) return; const first = !now; W = w; H = h; small = upright(W, H); flat = !small && !CAP && H <= 480;
    cam = [Math.cos(TILT), Math.sin(TILT), Math.max(H * 1.55, W * 0.9), 0]; const D = cam[2], topY = (H / 2) * D / (D * cam[0] - (H / 2) * cam[1]), low = (-H / 2) * D / (D * cam[0] + (H / 2) * cam[1]), wide = W * (D + topY * cam[1]) / D; land = [-wide / 2 - 30, low - 30, wide + 60, topY - low + 60]; box = { x: flat ? -100 : 0, y: small && H < 520 && !document.querySelector('.label')?.offsetHeight ? -80 /* the keyboard is out and the title gone: under the chips */ : small ? H * 0.07 : H * 0.045 }; label = small ? [W * 0.95, 215] : flat ? [250, 130] : [470, 300];
    quiet.fill(-999); [['.top'], ['.label h1', '.label .line', '.label .hint'], ['.label .btn'], ['.next']].forEach((names, i) => { const r = names.flatMap((q) => [...document.querySelectorAll(q)]).flatMap((e) => [e, ...e.querySelectorAll('*')]).map((e) => e.getBoundingClientRect()).filter((e) => e.width > 1); if (r.length) quiet.set([Math.min(...r.map((e) => e.left)) - 8, H - Math.max(...r.map((e) => e.bottom)) - 6, Math.max(...r.map((e) => e.right)) + 8, H - Math.min(...r.map((e) => e.top)) + 6], i * 4); });
    tX?.free(); tX2?.free(); tR?.free(); const k = Math.min(0.5, Math.sqrt(520000 / (land[2] * land[3]))), size = [Math.ceil(land[2] * k), Math.ceil(land[3] * k)]; tX = target(gl, ...size, { format: 'rg16f' }); tX2 = target(gl, ...size, { format: 'rg16f' }); tR = target(gl, ...size); tR.k = k;
    if (first) { const a = new Float32Array(N * 4), c = new Float32Array(N * 4); for (let i = 0; i < N; i++) { const q = SAND[own[i]]; a[i * 4 + 3] = -0.4; c[i * 4] = q[0] / 255; c[i * 4 + 1] = q[1] / 255; c[i * 4 + 2] = q[2] / 255; } seed = a; gl.bindTexture(gl.TEXTURE_2D, S.C.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SIDE, SIDE, gl.RGBA, gl.FLOAT, c); now = { word: 'RAY' }; }
    show(now, true); if (first) { per = perTo; for (let i = 0, a = seed; i < N; i++) { const j = i * 4, u = rand(); a[j] = goal[j] + (rand() - 0.5) * 90; a[j + 1] = goal[j + 1] + (rand() - 0.5) * 90; a[j + 2] = 30 + 760 * u; } S.A.update(seed, false); seed = null; }
  }

  /* ---- each frame */
  const toTable = (x, y) => { const X = x - W / 2, Y = H / 2 - y, v = Y * cam[2] / (cam[2] * cam[0] - Y * cam[1]); return [X * (cam[2] + v * cam[1]) / cam[2], v]; };
  let seed = null, hx = null, hy = 0, press = 0, hiss = null, slowFor = 0, look = { x: 0, y: 0 };
  const into = (t) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, t ? t.w : gl.drawingBufferWidth, t ? t.h : gl.drawingBufferHeight); };
  function simulate(dt, t) {
    const [x, y] = toTable(P.x, P.y); if (hx === null || (P.user && P.idle > 1)) { hx = x; hy = y; } const vx = clamp((x - hx) / dt, -2600, 2600), vy = clamp((y - hy) / dt, -2600, 2600), sp = Math.hypot(vx, vy), touch = P.type !== 'mouse' && !P.auto, on = P.auto ? P.down : touch ? P.down : P.inside; press += ((on ? Math.min(1, sp / 260) : 0) - press) * Math.min(1, dt * 18);
    const tap = P.pressed && !P.auto, R = (small ? 40 : 58) * (P.down ? 1.35 : 1), live = now.pic?.live ? now.pic.live(t, look).map((v) => v * mapWide()) : [0, 0], sw = now.pic?.sway ? [Math.sin(t * 0.5) * now.pic.sway, Math.cos(t * 0.37) * now.pic.sway * 0.6] : [0, 0];
    const lk = clamp(1 - Math.exp(-dt * 5), 0, 1); look.x += (clamp((x - box.x) / (W * 0.36), -1, 1) - look.x) * lk; look.y += (clamp((y - box.y) / (H * 0.36), -1, 1) - look.y) * lk;
    if (gale > 0.02) { pass(gl, P_.wind, { land, t, sweep }, tWind); }
    pass(gl, P_.step, { tA: S.A, tB: S.B, tC: S.C, tGoal, tTint, tWind, land, dt, change, gale, span: land[2], sweep, live, sway: sw, push: [vx, vy], hand: [x, y, R, press], burst: [x, y, small ? 80 : 125, tap ? 1 : 0] }, S2); [S, S2] = [S2, S]; change = 0; gale *= Math.exp(-dt * 0.42); if (gale < 0.04) gale = 0; hx = x; hy = y; per += (perTo - per) * Math.min(1, dt * 1.6);
    if (tap && sound.on) sound.noise({ d: 0.5, g: 0.16, f: 1500, to: 600, q: 0.6, pan: P.nx * 0.6, wet: 0.2 });
    if (sound.on) { hiss ||= sound.bed({ type: 'bandpass', f: 4200, q: 0.5 }); hiss.level(Math.min(0.10, press * sp / 9000 + (gale > 0.3 ? (gale - 0.3) * 0.05 : 0))); hiss.freq(3200 + sp * 1.1); }
  }
  const mapWide = () => { const r = roomFor(), p = now.pic; return p ? Math.min(r.w * (p.wide || 1), r.h * (p.tall || 1) * p.w / p.h) : 1; };
  function draw(t) {
    const win = [W, H], a = 0.15 * Math.sin(t * 0.21) * (calm() ? 0.3 : 1) + 2.49, el_ = 0.45, lamp = [Math.cos(a) * Math.cos(el_), Math.sin(a) * Math.cos(el_), Math.sin(el_)], v = { win, cam, land, lamp, t }, s = { tA: S.A, tB: S.B, tC: S.C }, share = N / n, size = (small ? 1.75 : 2.05) * Math.sqrt(share);
    into(tX); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(none); const dot_ = clamp(7.2 * tR.k, 2, 6); P_.heap.use().set({ ...s, land, lamp, dot_ }); gl.drawArrays(gl.POINTS, 0, n); gl.disable(gl.BLEND);
    const spread = 2.6 * tR.k; pass(gl, P_.smooth, { tX, d: [spread, 0] }, tX2); pass(gl, P_.smooth, { tX: tX2, d: [0, spread] }, tX); const px = 1 / (tR.k * tR.k), unit = px / (dot_ * dot_ * 0.2618);          // one splat holds one grain
    pass(gl, P_.relief, { tX, land, lamp, per: per * share * unit / px, top: 44 }, tR);
    pass(gl, P_.table, { ...v, tR, pr: stage.pr });
    gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(none); P_.grain.use().set({ ...v, ...s, quiet, wide: small ? 136 : 170, tR, pr: stage.pr, size }); gl.drawArrays(gl.POINTS, 0, n);
    gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); P_.fly.use().set({ ...v, ...s, quiet, wide: small ? 136 : 170, tR, pr: stage.pr, size }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST);
  }

  /* ---- left alone, it writes and draws by itself */
  const pic = (name) => ({ pic: PICTURES.find((p) => p.name === name) }), acts = [[3.0, { word: 'RAY' }], [5.0, pic('Eye')], [4.8, pic('Manta')], [4.4, { word: 'SAND' }], [5.0, pic('Prism')], [5.6, pic('Face')], [4.4, { word: 'HELLO' }]]; let act = 0, left = acts[0][0];
  stage.auto = (t) => {
    if (now.word) { const u = left > 0 ? clamp((acts[act][0] - left - (act ? 2.3 : 1.25)) / 1.15) : 0; if (u > 0 && u < 1) return { x: W * lerp(0.20, 0.82, act ? 1 - smooth(0, 1, u) : smooth(0, 1, u)), y: H * (0.60 - 0.30 * Math.sin(u * Math.PI)), down: true }; return { x: P.x || W * 0.1, y: P.y || H * 0.7, down: false }; }
    return { x: W * (0.5 + 0.42 * Math.sin(t * 1.15 - 2.2)), y: H * (0.46 + 0.36 * Math.cos(t * 0.92)), down: false };
  };
  stage.onResize(build);
  stage.run((dt, t) => {
    if (typed > 0) { typed -= dt; if (typed <= 0) { typed = -1; show({ word: field.value }); } }
    if (P.auto && document.activeElement !== field) { left -= dt; if (left <= 0) { act = (act + 1) % acts.length; left = acts[act][0]; field.value = ''; show(acts[act][1]); } }
    if (!CAP && dt > 1 / 42) { if (++slowFor > 50 && n > 62500) { n = n > 130000 ? 125000 : 62500; slowFor = -60; } } else if (slowFor > 0) slowFor -= 0.5;
    /* a little arithmetic every frame: the next picture first, then the ones nobody has asked for yet */
    if (job) { const wait = now.pic && !now.pic.map; if (some(job, clamp(dt * 350, 3, 9) * (wait ? 2 : 1), wait ? 20 : 5)) job = null; }
    else if (t > 0.4 && ahead !== 0) { ahead ||= (function* () { for (const p of PICTURES) if (p.draw) yield* paint(p); })(); const t0 = performance.now(); if (CAP || (rest -= dt * 200) <= 0) { if (some(ahead, 1.5, 3)) ahead = 0; rest = performance.now() - t0; } }                 // never more than a fifth of the time
    simulate(Math.min(dt, 1 / 30), t); draw(t);
  });
  window.__sand = () => ({ n, per, gale, now: now.word || now.pic?.name });
});
