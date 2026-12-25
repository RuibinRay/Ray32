/*
 * The paint of RESPRAY. A see-through canvas lies over the live page and draws three things: the booth around the panel,
 * the next design wherever paint has landed, and the gun. How much paint has landed is a small float texture (red is
 * thickness, green is how wet it still is) that every puff adds to.
 */
import { context, Program, pass, texture, target, GLSL } from '../../engine/gl.js';
import { rng } from '../../engine/math.js';

const M = [0.44, 0.44];                       // how far the spray is tracked beyond the panel, in panel widths and heights
const MAX = 24, RUNS = 10, GRAIN = 640;
export const NOZZLE = [0.1022, 0.4017], HOSE = [0.6146, 0.9], GUN_RATIO = 480 / 720;

/**
 * Droplets land one after another at random places. Each pixel remembers how much of the sheet was already covered when
 * its own droplet arrived, so asking "is there paint here?" is one comparison, and 40% paint is 40% of the pixels.
 * The last twentieth are single pixels, which almost every droplet misses: they get their turn by lot, in half the time.
 */
function landing(size, rnd) {
  const n = size * size, u = new Uint8Array(n).fill(255); let left = n;
  while (left > n * 0.05) {
    const z = rnd(), r = z < 0.0006 ? 3.4 + rnd() * 3.2 : z < 0.009 ? 1.8 + rnd() * 1.5 : 0.52 + rnd() * 0.72;
    const cx = rnd() * size, cy = rnd() * size, x0 = Math.floor(cx - r), y0 = Math.floor(cy - r), v = Math.min(254, (1 - left / n) * 255), k = Math.ceil(r * 2) + 1;
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
      const dx = x0 + i + 0.5 - cx, dy = y0 + j + 0.5 - cy; if (dx * dx + dy * dy > r * r) continue;
      const at = ((y0 + j + size) % size) * size + ((x0 + i + size) % size); if (u[at] === 255) { u[at] = v; left--; }
    }
  }
  for (let i = 0; i < n; i++) if (u[i] === 255) u[i] = 242 + rnd() * 13;
  return u;
}

const PUFF_V = `
uniform vec4 uS[${MAX}]; uniform vec2 uA[${MAX}]; out vec2 v; flat out vec2 a;
void main(){ vec2 c = vec2((gl_VertexID == 1 || gl_VertexID == 2 || gl_VertexID == 4) ? 1. : -1., (gl_VertexID == 2 || gl_VertexID > 3) ? 1. : -1.);
  v = c * 5.; a = uA[gl_InstanceID]; vec4 s = uS[gl_InstanceID]; gl_Position = vec4((s.xy + v * s.zw) * 2. - 1., 0., 1.); }`;
const PUFF_F = `in vec2 v; flat in vec2 a; void main(){ float r = dot(v, v); o = vec4(a * (exp(-.5 * r) + .03 * exp(-.09 * r)), 0., 0.); }`;
const DRY_F = `uniform vec2 uK; void main(){ o = vec4(uK, 1., 1.); }`;

const COMMON = `${GLSL.hash}${GLSL.noise}
uniform sampler2D uField, uWall, uUnder, uNext, uDrops; uniform vec4 uBox; uniform vec2 uM; uniform float uFill, uGrain; uniform vec3 uTin;
uniform vec4 uRun[${RUNS}]; uniform vec2 uRunB[${RUNS}]; uniform int uRuns;
float land(float d, float u, float soft){
  float paint = (1. - exp(-d)) * (1. + soft);
  return smoothstep(u, u + soft, paint);
}
vec2 toField(vec2 q){ return (q + uM) / (1. + 2. * uM); }
vec2 field(vec2 q){ vec2 f = toField(q), e = step(vec2(0), f) * step(f, vec2(1)); return texture(uField, f).rg * e.x * e.y; }
/* the paint that has landed on the panel: colour and cover, plus how strongly this pixel sits on the lit rim of a droplet */
vec4 painted(vec2 p, vec2 q, out float rim, out float gleam){
  float D = field(q).r + uFill * 7.; vec2 g = (p - uBox.xy) * uGrain;
  float u = texture(uDrops, g).r;
  float c = land(D, u, .07);
  float v = texture(uDrops, g - uGrain * vec2(.9, 1.1)).r; rim = c - land(D, v, .07); gleam = 0.;
  vec3 n = texture(uNext, q).rgb;
  for (int i = 0; i < uRuns; i++) {                          /* a run drags the colour it started from down over the page */
    vec4 r = uRun[i]; float hw = r.w * mix(.6, 1., smoothstep(r.z - r.w * 6., r.z - r.w * .5, p.y)) * (.93 + .07 * sin(p.y * .09 + uRunB[i].y));
    float dx = p.x - r.x - 1.6 * sin(p.y * .021 + uRunB[i].y), d = length(vec2(dx, p.y - clamp(p.y, r.y, r.z))) - hw, m = smoothstep(.8, -.8, d); if (m <= 0.) continue;
    float wet = uRunB[i].x, x = dx / hw; vec3 s = textureLod(uNext, vec2(q.x - .5 * dx / uBox.z, (r.y - uBox.y) / uBox.w), 1.).rgb;
    vec3 run = mix(n, s * (1.03 - .2 * x * x), wet);
    n = mix(n, run, m); c = max(c, m); rim = mix(rim, -.5 * smoothstep(.55, 1., x), m * wet); gleam = max(gleam, m * wet * smoothstep(.34, .0, abs(x + .38)) * (.35 + .65 * smoothstep(r.z - hw * 3.4, r.z - hw * 1.2, p.y)));
  }
  vec4 under = texture(uUnder, q);
  return vec4(under.rgb * (1. - c) + n * c, under.a * (1. - c) + c);
}`;

const BAKE_F = `${COMMON}
uniform vec2 uSize; void main(){ vec2 q = gl_FragCoord.xy / uSize; float a, b; o = painted(uBox.xy + q * uBox.zw, q, a, b); }`;
const DUST_F = `uniform sampler2D uField; uniform vec3 uTin; uniform vec2 uSize;
void main(){ float c = 1. - exp(-.34 * texture(uField, gl_FragCoord.xy / uSize).r); o = vec4(uTin * c, c); }`;
/* the wet film as the light sees it: the droplets run together, so the lamps stay long clean lines */
const FILM_F = `uniform sampler2D uA; uniform vec2 uStep, uSize; uniform int uFirst;
void main(){ vec2 v = gl_FragCoord.xy / uSize; float s = 0., k = 0.; for (int i = -12; i <= 12; i++) { float x = float(i), g = exp(-x * x / 62.), d = uFirst == 1 ? 1. - exp(-.6 * texture(uA, v + uStep * x).g) : texture(uA, v + uStep * x).r; s += g * d; k += g; } o = vec4(s / k); }`;
/* jobs done before this one: a halo of spray around a clean rectangle where another panel used to hang */
const GHOST_F = `${GLSL.hash}${GLSL.noise} uniform vec2 uSize, uPx; uniform vec4 uRect; uniform vec4 uCol;
void main(){ vec2 f = gl_FragCoord.xy / uSize, d = (abs(f - uRect.xy) - uRect.zw) * uPx; float s = length(max(d, 0.)) + min(max(d.x, d.y), 0.);
  float c = uCol.a * smoothstep(-1.5, 1.5, s) * exp(-max(s, 0.) / 62.) * (.35 + vnoise(f * uPx * .012 + uCol.rg * 9.)); o = vec4(uCol.rgb * c, c); }`;

const BOOTH_F = `${COMMON}
uniform vec2 uView, uNoz; uniform vec4 uMist, uQuiet, uQuiet2, uQuiet3; uniform float uPr, uPaint, uWet, uT; uniform sampler2D uFilm;
float box(vec2 p, vec2 c, vec2 h, float r){ vec2 d = abs(p - c) - h + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
float moist(vec2 f){ return texture(uFilm, f).r; }
vec2 slope(vec2 f, vec2 t){ return vec2(moist(f + vec2(t.x, 0)) - moist(f - vec2(t.x, 0)), moist(f + vec2(0, t.y)) - moist(f - vec2(0, t.y))); }
vec3 wall(vec2 p, vec2 q){
  vec2 s = p / uView, mid = uBox.xy + uBox.zw * .5; vec3 c = vec3(.862, .846, .815) * mix(1.05, .905, smoothstep(-.1, 1.05, s.y)) * (1. - .09 * pow(abs(s.x - .6) * 1.7, 2.));
  float S = uBox.z < 480. ? 3000. : uBox.z * .5, x = (fract((p.x - mid.x) / S + (uBox.z < 480. ? .5 : 0.)) - .5) * S; x = S * .5 - abs(x) > 3. ? 9. : (x > 0. ? x - S * .5 : x + S * .5);   /* seams between the sheets of the wall */
  c *= 1. - .13 * smoothstep(1.1, .2, abs(x)) ; c += .05 * smoothstep(1.1, .2, abs(x - 1.5));
  vec2 g = p * uGrain, f = toField(q), e = step(vec2(0), f) * step(f, vec2(1)); float u = texture(uDrops, g).r, in_ = e.x * e.y;
  vec2 aw = smoothstep(vec2(170., 90.), vec2(0.), max(vec2(0), abs(p - uQuiet.xy) - uQuiet.zw)), nx = smoothstep(vec2(120., 60.), vec2(0.), max(vec2(0), abs(p - uQuiet2.xy) - uQuiet2.zw)), up = smoothstep(vec2(90., 46.), vec2(0.), max(vec2(0), abs(p - uQuiet3.xy) - uQuiet3.zw)); float cap = .62 * (1. - .75 * max(max(aw.x * aw.y, nx.x * nx.y), up.x * up.y));     /* less of it behind the label, the next link and the menu */
  vec4 old = texture(uWall, f) * in_; float a = 1. - (1. - old.a) * 1., live = 1. - exp(-.34 * texture(uField, f).r * in_ * uPaint);
  c = mix(c, old.rgb / max(old.a, .001), smoothstep(u, u + .2, a * 1.1) * cap); c = mix(c, uTin, smoothstep(u, u + .2, live * 1.15) * cap);
  for (int k = 0; k < 2; k++) {                                                                                                   /* the rack */
    float y = uBox.y + uBox.w * (k == 0 ? .2 : .8), v = (p.y - y) / 4.; c *= 1. - .2 * exp(-pow((p.y - y - 11.) / 6., 2.)) * step(1., abs(v));
    if (abs(v) < 1.) { float h = 1. - abs(v + .35) / 1.35; c = mix(mix(vec3(.40, .395, .385), vec3(.74, .73, .71), aw.x * aw.y) /* no dark line through the words of the label */, vec3(.97, .965, .95), h * h) * mix(1.02, .93, s.y); c = mix(c, old.rgb / max(old.a, .001), .4 * smoothstep(u, u + .3, old.a)); }
  }
  float far = box(p, mid + vec2(4., 20.), uBox.zw * .5 - 6., 10.), near = box(p, mid + vec2(1., 4.), uBox.zw * .5, 3.), side = box(p, mid + vec2(1., 1.5), uBox.zw * .5 + 1.5, 1.);
  c *= 1. - .34 * (1. - .85 * nx.x * nx.y) * exp(-max(far, 0.) / 30.); c *= 1. - .34 * exp(-max(near, 0.) / 5.); /* the shadow of the sheet is lighter where the next link stands in it */ return mix(c, vec3(.60, .585, .56) * (p.y > mid.y ? .82 : 1.12), step(side, 0.));
}
void main(){
  vec2 p = vec2(gl_FragCoord.x / uPr, uView.y - gl_FragCoord.y / uPr), q = (p - uBox.xy) / uBox.zw; vec4 c;
  if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) {
    float rim, gleam; c = painted(p, q, rim, gleam);
    vec2 f = toField(q), t = 9. / vec2(textureSize(uField, 0)); float wet = smoothstep(.42, .93, moist(f)), all = 1. - exp(-uWet);
    c.rgb += c.a * rim * (rim > 0. ? .16 : .3) * (.25 + .75 * max(wet, all)); c *= uPaint;
    /* two lamps of the booth in the wet paint: the slope of the film decides where they show */
    vec2 N = -slope(f, t) * .3 * (1. - .7 * all); N += (vnoise(p * .13) - .5) * .003 + (vnoise(p * .019 + 7.) - .5) * .014;
    float a = (q.y - .24) * .4 + N.y + (q.x - .5) * .05 + .3 * N.x, lamp = smoothstep(.0135, .0085, abs(a)) + .55 * smoothstep(.0085, .005, abs(a - .036)) + .16 * exp(-pow(a / .045, 2.));
    lamp *= smoothstep(-.02, .1, q.x + N.x) * smoothstep(1.02, .9, q.x + N.x); float film = max(wet, all), g = film * film * lamp * .62 + gleam * .85 * uPaint; c = vec4(c.rgb + g * (1. - .35 * c.rgb), max(c.a, g));
  } else c = vec4(wall(p, q), 1.);
  vec2 mid = uBox.xy + uBox.zw * .5; for (int k = 0; k < 4; k++) {                                                                  /* four clips hold the panel to the rack */
    vec2 at = vec2(k % 2 == 0 ? uBox.x - 1. : uBox.x + uBox.z + 1., uBox.y + uBox.w * (k < 2 ? .2 : .8)); float d = box(p, at, vec2(7., 13.), 2.5);
    c = mix(c, vec4(0, 0, 0, 1), .3 * exp(-max(box(p, at + vec2(1.5, 4.), vec2(7., 13.), 3.), 0.) / 3.) * step(0., d)); if (d < .7) { float v = (p.x - at.x) / 7.; vec3 m = mix(vec3(.93), vec3(.55), smoothstep(-.8, 1., v)) * (1. - .2 * smoothstep(-13., 13., p.y - at.y)); m = mix(m, vec3(.34), smoothstep(3.4, 2.7, length(p - at))); m = mix(m, vec3(.8), smoothstep(.9, .4, abs(dot(p - at, vec2(.7, .7)))) * smoothstep(3., 2.4, length(p - at))); c = mix(c, vec4(m, 1.), smoothstep(.7, -.3, d)); }
  }
  if (uMist.w > .004) {                                                                                                            /* paint still in the air */
    vec2 ax = uMist.xy - uNoz; float k = clamp(dot(p - uNoz, ax) / dot(ax, ax), 0., 1.), w = mix(2., uMist.z * .62, k), d = length(p - mix(uNoz, uMist.xy, k));
    float puff = vnoise(vec3(p * .019 + vec2(-uT * 1.6, uT * 1.1), uT * 5.)), a = exp(-d * d / (w * w)) * mix(.62, .2, k) + .24 * exp(-dot(p - uMist.xy, p - uMist.xy) / (uMist.z * uMist.z * 3.4)) * (.35 + puff);
    a = min(.8, a * uMist.w); vec3 m = mix(uTin, vec3(1), .28); c = vec4(c.rgb * (1. - a) + m * a, c.a * (1. - a) + a);
  }
  o = c;
}`;

const GUN_V = `
uniform vec2 uView, uPos, uAnchor, uSize; uniform float uRot, uGrow; out vec2 v;
void main(){ vec2 c = vec2((gl_VertexID == 1 || gl_VertexID == 2 || gl_VertexID == 4) ? 1. : 0., (gl_VertexID == 2 || gl_VertexID > 3) ? 1. : 0.); v = (c - .5) * uGrow + .5;
  vec2 d = (v - uAnchor) * uSize; float s = sin(uRot), k = cos(uRot); vec2 p = uPos + vec2(d.x * k - d.y * s, d.x * s + d.y * k); gl_Position = vec4(p.x / uView.x * 2. - 1., 1. - p.y / uView.y * 2., 0., 1.); }`;
const GUN_F = `in vec2 v; uniform sampler2D uG0, uG1, uMask; uniform vec3 uTin; uniform float uTrig, uLevel, uSlosh, uAlpha; uniform int uShade;
void main(){
  if (uShade == 1) { float a = textureLod(uG0, clamp(v, 0., 1.), 4.6).a * smoothstep(1.02, .86, v.y); vec2 e = smoothstep(vec2(-.12), vec2(.02), v) * smoothstep(vec2(1.12), vec2(.98), v); o = vec4(0, 0, 0, a * e.x * e.y * uAlpha); return; }
  vec4 g = mix(texture(uG0, v), texture(uG1, v), uTrig); float m = texture(uMask, v).r, y = uLevel + uSlosh * (v.x - .37) + .006 * sin(clamp((v.x - .19) / .37, 0., 1.) * 3.14159);
  float full = smoothstep(y - .0025, y + .0025, v.y), top = smoothstep(.013, .004, abs(v.y - y + .006)); vec3 paint = g.rgb * uTin * 1.04 + pow(g.r, 9.) * .16 * g.a, plastic = g.rgb * mix(vec3(1), uTin, .2) * .97;
  vec3 c = mix(plastic, paint, full); c = mix(c, mix(uTin, vec3(1), .22) * g.a * .95, top * .7); o = vec4(mix(g.rgb, c, m), g.a) * uAlpha * smoothstep(.916, .902, v.y); }`;
const HOSE_V = `
uniform vec2 uView, uP[4]; uniform float uW; out float s; out float l;
vec2 at(float t){ float k = 1. - t; return k*k*k*uP[0] + 3.*k*k*t*uP[1] + 3.*k*t*t*uP[2] + t*t*t*uP[3]; }
void main(){ float t = float(gl_VertexID / 2) / 40.; s = float(gl_VertexID % 2) * 2. - 1.; vec2 a = at(t), d = normalize(at(t + .01) - at(t - .01)); l = t; vec2 p = a + vec2(-d.y, d.x) * s * uW; gl_Position = vec4(p.x / uView.x * 2. - 1., 1. - p.y / uView.y * 2., 0., 1.); }`;
const HOSE_F = `in float s; in float l; uniform float uAlpha; uniform int uShade;
void main(){ float e = smoothstep(1., .86, abs(s)); if (uShade == 1) { o = vec4(0, 0, 0, uAlpha * .8 * exp(-s * s * 3.)); return; } vec3 c = vec3(.085, .09, .1) + .26 * exp(-pow((s + .1) / .2, 2.)) + .1 * exp(-pow((s - .62) / .12, 2.)); o = vec4(c * (1. - .5 * s * s), 1.) * e * uAlpha; }`;

export function paintshop(canvas, { gun0, gun1, mask }) {
  const gl = context(canvas, { alpha: true, premultipliedAlpha: true }), rnd = rng(32), vao = gl.createVertexArray();
  const P = { puff: new Program(gl, PUFF_F, PUFF_V), dry: new Program(gl, DRY_F), bake: new Program(gl, BAKE_F), dust: new Program(gl, DUST_F), ghost: new Program(gl, GHOST_F), film: new Program(gl, FILM_F), booth: new Program(gl, BOOTH_F), gun: new Program(gl, GUN_F, GUN_V), hose: new Program(gl, HOSE_F, HOSE_V) };
  const drops = texture(gl, null, { w: GRAIN, h: GRAIN, format: 'r8', wrap: gl.REPEAT, data: landing(GRAIN, rnd) });
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); const G0 = texture(gl, gun0, { mip: true }), G1 = texture(gl, gun1, { mip: true }), GM = texture(gl, mask, { mip: true }); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic'), blank = target(gl, 1, 1, { format: 'rgba8' });
  let field, dust, filmA, filmB, under = blank, next = blank, box = [0, 0, 100, 100], key = '';
  const S = new Float32Array(MAX * 4), A = new Float32Array(MAX * 2); let count = 0;
  const runData = new Float32Array(RUNS * 4), runMore = new Float32Array(RUNS * 2);
  const fresh = (t) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindFramebuffer(gl.FRAMEBUFFER, null); };
  const quads = (prog, u, n) => { prog.use().set(u); gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n); };
  const flush = () => {
    if (!count) return; gl.bindFramebuffer(gl.FRAMEBUFFER, field.fb); gl.viewport(0, 0, field.w, field.h); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    quads(P.puff, { uS: S, uA: A }, count); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); count = 0;
  };
  const shared = (s) => ({ uField: field, uWall: dust, uUnder: under, uNext: next, uDrops: drops, uBox: box, uM: M, uFill: s.fill, uGrain: s.grain / GRAIN, uTin: s.tin, uRun: runData, uRunB: runMore, uRuns: s.runs.length });
  const packRuns = (runs) => runs.forEach((r, i) => { runData.set([r.x, r.y, r.y1, r.w], i * 4); runMore[i * 2] = r.wet; runMore[i * 2 + 1] = r.seed; });
  return {
    gl, M,
    /** Where the panel is. The spray is kept in panel units, so moving or resizing the panel keeps the paint. */
    place(b, kind, tints) {
      box = b; if (key === kind) return; key = kind; field?.free(); dust?.free(); filmA?.free(); filmB?.free();
      const k = 0.6, w = Math.round(b[2] * (1 + 2 * M[0]) * k), h = Math.round(b[3] * (1 + 2 * M[1]) * k); field = target(gl, w, h, { format: 'rg16f' }); dust = target(gl, w, h, { format: 'rgba8' }); const fw = Math.round(w / 5), fh = Math.round(h / 5); filmA = target(gl, fw, h, { format: 'r16f' }); filmB = target(gl, fw, fh, { format: 'r16f' });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const phone = kind === 'phone', old = phone ? [[0.5, 0.52, 0.3, 0.33], [0.46, 0.47, 0.35, 0.24]] : [[0.4, 0.5, 0.2, 0.4], [0.55, 0.46, 0.33, 0.29], [0.72, 0.53, 0.17, 0.36], [0.47, 0.56, 0.36, 0.27]];
      old.forEach((r, i) => pass(gl, P.ghost, { uSize: [w, h], uPx: [w / k, h / k], uRect: r, uCol: [...tints[i], 0.36] }, dust)); gl.disable(gl.BLEND);
    },
    /** One puff, in CSS pixels: centre, half width, half height, how much paint. */
    puff(x, y, rx, ry, amount, wet = amount) {
      const fx = 1 / (box[2] * (1 + 2 * M[0])), fy = 1 / (box[3] * (1 + 2 * M[1]));
      S.set([(x - box[0]) * fx + M[0] / (1 + 2 * M[0]), (y - box[1]) * fy + M[1] / (1 + 2 * M[1]), rx * fx, ry * fy], count * 4); A[count * 2] = amount; A[count * 2 + 1] = wet; if (++count === MAX) flush();
    },
    dry(dt, tau) { flush(); gl.enable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.SRC_COLOR); pass(gl, P.dry, { uK: [1, Math.exp(-dt / tau)] }, field); gl.disable(gl.BLEND); },
    picture(img) { if (next !== blank) gl.deleteTexture(next.tex); next = img ? texture(gl, img, { mip: true }) : blank; if (img && aniso) { gl.bindTexture(gl.TEXTURE_2D, next.tex); gl.texParameteri(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); } },
    /** Another paint before this one was finished: what is on the panel so far becomes the ground for the next. */
    keep(s, pr) { flush(); packRuns(s.runs); const w = Math.round(box[2] * pr), h = Math.round(box[3] * pr), t = target(gl, w, h, { format: 'rgba8' }); pass(gl, P.bake, { ...shared(s), uSize: [w, h] }, t); if (under !== blank) under.free(); under = t; this.settle(s); },
    /** Spray that missed the panel stays on the wall; the panel itself starts clean but keeps its shine. */
    settle(s) { flush(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); pass(gl, P.dust, { uField: field, uTin: s.tin, uSize: [dust.w, dust.h] }, dust); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, field.fb); gl.colorMask(true, false, false, false); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.colorMask(true, true, true, true); gl.bindFramebuffer(gl.FRAMEBUFFER, null); },
    strip() { if (under !== blank) { under.free(); under = blank; } },
    wipe() { count = 0; fresh(field); },
    draw(s, w, h, pr) {
      flush(); packRuns(s.runs); const view = [w, h];
      pass(gl, P.film, { uA: field, uStep: [1.5 / field.w, 0], uSize: [filmA.w, filmA.h], uFirst: 1 }, filmA); pass(gl, P.film, { uA: filmA, uStep: [0, 1.5 / field.h], uSize: [filmB.w, filmB.h], uFirst: 0 }, filmB);
      pass(gl, P.booth, { ...shared(s), uFilm: filmB, uView: view, uPr: pr, uPaint: s.paint, uWet: s.wet, uT: s.t % 600, uMist: s.mist, uNoz: s.gun.pos, uQuiet: s.quiet, uQuiet2: s.quiet2, uQuiet3: s.quiet3 });
      const g = s.gun; if (g.alpha < 0.01) return;
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(vao);
      const base = { uView: view, uAnchor: NOZZLE, uSize: g.size, uRot: g.rot, uG0: G0, uG1: G1, uMask: GM, uTin: s.tin, uTrig: g.trig, uLevel: g.level, uSlosh: g.slosh }, lift = g.size[1] * (0.07 + 0.05 * g.back);
      P.hose.use().set({ uView: view, uP: g.shadowHose, uW: g.size[1] * 0.034, uAlpha: 0.2 * g.alpha, uShade: 1 }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 82);
      P.gun.use().set({ ...base, uPos: [g.pos[0] + lift, g.pos[1] + lift * 1.35], uGrow: 1.3, uShade: 1, uAlpha: 0.34 * g.alpha }); gl.drawArrays(gl.TRIANGLES, 0, 6);
      P.hose.use().set({ uP: g.hose, uW: g.size[1] * 0.0218, uAlpha: g.alpha, uShade: 0 }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 82);
      P.gun.use().set({ uPos: g.pos, uGrow: 1, uShade: 0, uAlpha: g.alpha }); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.disable(gl.BLEND);
    },
  };
}
