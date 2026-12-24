/*
 * The desk: an open folder under a lamp, the papers on it with their shadows, and the fire.
 *
 * The fire is a front that crosses the paper. For every point the shader works out one number, how many pixels the point lies
 * behind that front, and the number alone decides between clean paper, brown paper, embers, char and nothing. The same number
 * feeds a small second picture in which heat rises, wobbles and cools: those are the flames, and blurred they light the desk.
 */
import { context, Program, pass, target, pingpong, texture, GLSL } from '../../engine/gl.js';

export const LAYERS = 3, SPOTS = 4, SPARKS = 56;

const NOISE = GLSL.hash + `
float h(vec2 i, float n){ return hash12(mod(i, n) + n * 1.73); }
float vn(vec2 p, float n){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i, n), h(i + vec2(1,0), n), f.x), mix(h(i + vec2(0,1), n), h(i + vec2(1,1), n), f.x), f.y); }
float fb(vec2 uv, float n, int k){ float a = .5, s = 0., t = 0.; for (int i = 0; i < k; i++) { s += a * vn(uv * n, n); t += a; n *= 2.; a *= .52; } return clamp((s / t - .5) * 1.55 + .5, 0., 1.); }
float fibre(vec2 uv, float n){ vec2 p = uv * n, i = floor(p); float v = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 c = i + vec2(x, y), r = hash22(mod(c, n) + 3.7), s = hash22(mod(c, n) + 91.3); float a = s.x * 6.283, L = .3 + .5 * s.y; vec2 d = vec2(cos(a), sin(a)), q = p - c - r;
    float u = clamp(dot(q, d), -L, L); vec2 e = q - d * u - vec2(-d.y, d.x) * (r.x - .5) * 1.3 * u * u; v += (r.y < .55 ? -1. : 1.) * smoothstep(1.15, .15, length(e) * 512. / n) * smoothstep(L, L * .4, abs(u)); } return v; }
void main(){ vec2 uv = gl_FragCoord.xy / 512.; o = vec4(fb(uv, 3., 6), fb(uv + .31, 11., 5), fb(uv + .67, 37., 4), fibre(uv, 30.) + .7 * fibre(uv + .43, 47.)); }`;

/* manila board: pale brown, full of short fibres, scored where it folds */
const FOLDER = `
uniform vec2 uRes; uniform float uPr, uFold, uS; uniform sampler2D uNoise;
void main(){ vec2 p = vec2(gl_FragCoord.x, uRes.y * uPr - gl_FragCoord.y) / uPr; vec4 n = texture(uNoise, p / 760.), m = texture(uNoise, p / 300. + .2), f = texture(uNoise, p.yx / 410. + .6);
  vec3 c = vec3(.851, .788, .639) * (1. + (n.r - .5) * .05 + (m.g - .5) * .03 + (m.b - .5) * .022); c = mix(c, vec3(.60, .47, .29), clamp(-m.a - .5 * f.a, 0., 1.) * .105); c = mix(c, vec3(.97, .93, .82), clamp(m.a + .5 * f.a, 0., 1.) * .13);
  if (uFold > 0.) { float d = p.x - uFold; for (int i = -1; i <= 1; i++) { float e = d - float(i) * 13. * uS; c *= 1. - .17 * exp(-e * e / 1.1) + .07 * exp(-(e - 2.2) * (e - 2.2) / 2.); } c *= 1. - .075 * exp(-abs(d) / (58. * uS)); if (d < 0.) c *= .985; }
  vec2 q = (p - uRes * vec2(.40, .20)) / length(uRes); c *= 1.035 - .42 * dot(q, q); o = vec4(c, 1.); }`;

const COMMON = GLSL.tone + `
uniform vec2 uRes; uniform float uNow, uSpan, uDur, uTime; uniform vec4 uBox[${LAYERS}], uAt[${LAYERS}], uMore[${LAYERS}]; uniform vec3 uFire[${LAYERS * SPOTS}]; uniform sampler2D uNoise; uniform vec2 uSlit;
/* on small windows a long page runs under two flaps of the folder; this is one between them */
float slit(vec2 p){ return clamp((p.y - uSlit.x) * 2. + .5, 0., 1.) * clamp((uSlit.y - p.y) * 2. + .5, 0., 1.); }
vec2 toSheet(int i, vec2 p){ vec2 d = p - uBox[i].xy; return vec2(d.x * uAt[i].x + d.y * uAt[i].y, d.y * uAt[i].x - d.x * uAt[i].y); }
/* pixels behind the front: below zero the fire has yet to come. l is a point of sheet i, measured from its middle */
float front(int i, vec2 l){ float e = -1e4; vec4 n = texture(uNoise, (l + float(i) * 171.) / 610.), m = texture(uNoise, l / 270. + .37); float rag = (n.r - .5) * 190. + (m.g - .5) * 74. + (m.b - .5) * 16.;
  for (int k = 0; k < ${SPOTS}; k++) { vec3 f = uFire[i * ${SPOTS} + k]; if (f.z < 0.) continue; vec2 d = l - f.xy; d.y *= d.y < 0. ? .80 : 1.22; float since = uNow - f.z; if (since <= 0.) continue;
    float rough = rag * min(1., since / 1.3);
    float reach = uSpan * pow(since / uDur, 1.22);
    e = max(e, reach - length(d) + rough); }
  return e; }
float inside(vec2 q, vec2 h, float s){ vec2 a = smoothstep(-s, s, q + h) * smoothstep(-s, s, h - q); return a.x * a.y; }`;

const HEAT = COMMON + `
uniform sampler2D uPrev; uniform vec2 uSize; uniform float uDt, uS;
void main(){ vec2 uv = gl_FragCoord.xy / uSize, p = vec2(uv.x, 1. - uv.y) * uRes; float t = uNow;
  vec4 a = texture(uNoise, p / (430. * uS) + vec2(0., t * .52)), b = texture(uNoise, p / (190. * uS) + vec2(.3, t * .95)); float old = texture(uPrev, uv).r;
  vec2 v = vec2((a.r - .5) * 190. + (b.g - .5) * 210., -(120. + 190. * min(old, 1.) + 90. * a.g)) * uS, from = p - v * uDt; vec4 was = texture(uPrev, vec2(from.x / uRes.x, 1. - from.y / uRes.y));
  float cool = 1.55 + 3.3 * b.r * b.r, heat = max(0., was.r - uDt * cool), smoke = was.g * exp(-uDt * .9) + uDt * .8 * smoothstep(.05, .3, was.r) * smoothstep(.55, .2, was.r);
  float src = 0.; for (int i = 0; i < ${LAYERS}; i++) { if (uAt[i].w < -.5) continue; vec2 l = toSheet(i, p); float in_ = inside(l, uBox[i].zw, 2.); if (in_ < .01) continue; float e = front(i, l); if (e < -14.) { src = mix(src, 0., in_); continue; } src = max(src * (1. - in_ * step(e, 4.)), in_ * smoothstep(-13., 1., e) * smoothstep(34., 9., e)); }
  float lick = texture(uNoise, p / (120. * uS) + vec2(t * .21, t * .6)).g; heat = max(heat, src * slit(p) * (.42 + .95 * smoothstep(.30, .75, lick))); o = vec4(heat, smoke, 0., 1.); }`;

const DESK = COMMON + `
uniform float uPr, uDark, uHot, uBar; uniform vec3 uDot; uniform sampler2D uFolder, uHeat, uT0, uT1, uT2;
/* what a burnt sheet leaves on the board: a brown outline where the fire held on at its edge, lighter inside, and ash in drifts. Three scales of noise, two of them turned, so nothing repeats */
vec3 scorch(vec3 c, vec2 p, vec2 l, vec2 h, float e){ float under = inside(l, h + 1., 8.) * smoothstep(-12., 120., e); if (under < .002) return c; vec2 r = mat2(.829, .559, -.559, .829) * p; vec4 a = texture(uNoise, r / 1270. + .21), b = texture(uNoise, p / 487. + .4), k = texture(uNoise, r / 173.);
  float d = max(0., min(h.x - abs(l.x), h.y - abs(l.y))), rim = exp(-d / (10. + 95. * a.r * a.r + 40. * b.g)), fresh = under * smoothstep(.05, .32, c.g); c *= mix(vec3(1.), vec3(.50, .355, .235), fresh * clamp(.10 + .30 * b.r + .85 * rim * (.45 + b.g), 0., 1.));
  c *= mix(vec3(1.), vec3(.30, .215, .16), fresh * rim * smoothstep(.36, .80, a.g * .6 + b.r * .5) * .8); float heap = smoothstep(.44, .68, a.b * .5 + b.r * .55), crumb = k.b * .60 + k.g * .24 + .10 * heap + .08 * rim;
  c = mix(c, vec3(.40, .315, .205), under * heap * smoothstep(.46, .86, k.r * .45 + k.g * .60) * .30); return mix(c, vec3(.014, .011, .009), under * smoothstep(.725, .765, crumb) * .9); }
vec3 paper(int i, vec2 l, vec4 ink){ vec2 h = uBox[i].zw; vec4 n = texture(uNoise, (l + float(i) * 133.) / 700.), f = texture(uNoise, l / 330. + float(i) * .3); vec3 c = vec3(.960, .938, .885);
  c *= 1. + (n.r - .5) * .026 + (f.b - .5) * .012 + f.a * .011;
  for (int k = 0; k < 2; k++) { float d = l.y - h.y * (k == 0 ? -.335 : .33); c *= 1. + uMore[i].z * (.030 * exp(-abs(d + 7.) / 9.) * step(d, 0.) - .038 * exp(-abs(d) / 8.) * step(0., d) - .05 * exp(-d * d * 1.4)); }
  return c * (1. - ink.a) + ink.rgb; }
void main(){ vec2 uv = gl_FragCoord.xy / (uRes * uPr), p = vec2(uv.x, 1. - uv.y) * uRes; vec3 bare = lin(texture(uFolder, uv).rgb), col = bare, glow = vec3(0); float laid = 0., foot = 0.;
  for (int i = 0; i < ${LAYERS}; i++) { if (uAt[i].w < -.5) continue; vec2 l = toSheet(i, p), h = uBox[i].zw; float lift = uAt[i].z, up = uMore[i].x; if (abs(l.x) > h.x + 70. + lift || abs(l.y) > h.y + 70. + lift + up) continue;
    foot = max(foot, inside(l, h + 8., 16.));
    /* its shadow, falling away from the lamp, with the holes the fire has made */
    vec2 so = l - vec2(3.5, 5.5) - lift * vec2(.32, .55), sc = l - vec2(1., 1.6) - lift * vec2(.2, .34); float alive = 1., e = -1e4; bool fire = uNow > 0.;
    if (fire) alive = 1. - smoothstep(4., 58., front(i, clamp(so, -h, h)));
    float sh = .30 * inside(so, h, 15. + lift * .55) + .34 * inside(sc, h, 2.6 + lift * .4) * (1. - smoothstep(0., 40., lift)); col *= 1. - sh * alive * vec3(.90, .96, 1.);
    /* what the heat leaves on the board underneath */
    if (fire && abs(l.x) < h.x + 40. && abs(l.y) < h.y + 40.) { e = front(i, l); col = scorch(col, p, l, h, e); }
    vec2 ed = h - abs(l); ed.y = up > 0. && l.y < 0. ? ed.y + up : ed.y; float cov = clamp(min(ed.x, ed.y) * uPr + .5, 0., 1.); if (cov <= 0.) continue;
    vec2 tuv = vec2((l.x + h.x) / (2. * h.x), (l.y + h.y + up) / (2. * h.y + up)); vec4 ink = i == 0 ? texture(uT0, tuv) : i == 1 ? texture(uT1, tuv) : texture(uT2, tuv);
    vec3 c; if (up > 0.) { c = ink.a > 0. ? ink.rgb / ink.a : vec3(0); cov *= ink.a; } else { c = paper(i, l, ink); if (uMore[i].y > 0.) { float r = uMore[i].y; for (int k = 0; k < 2; k++) { float d = length(l - vec2(-h.x + r * 2.5, h.y * (k == 0 ? -.40 : .40))); cov *= clamp((d - r) * uPr + .5, 0., 1.); c *= 1. - .16 * smoothstep(r + 2.2, r, d); } }
      c *= 1. + .05 * smoothstep(1.4, .2, min(l.x + h.x, l.y + h.y)) - .10 * smoothstep(1.3, .2, min(h.x - l.x, h.y - l.y)); }
    c = lin(c); vec2 q = (p - uRes * vec2(.40, .20)) / length(uRes); c *= 1.02 - .34 * dot(q, q); vec3 g = vec3(0);
    if (fire && e > -90.) { vec4 m = texture(uNoise, l / 210.), k = texture(uNoise, l / 74. + .13); float tilt = clamp((e - front(i, l + vec2(5., 7.))) / 9., -1., 1.); c *= 1. + tilt * .42 * smoothstep(-70., -4., e);
      float end = 20. + 70. * m.r * m.r; vec3 fray = vec3(34. * (m.g - .5), vec2(11., 26.) * (k.g - .5));
      float brown = smoothstep(-46., -4., e + fray.x);
      float black = smoothstep(-9., 1.5, e + fray.y);
      float ember = exp(-pow((e - 2.5) / 2.6, 2.));
      float hole = smoothstep(end, end + 2.5, e + fray.z);
      c *= mix(vec3(1.), vec3(.46, .215, .070), .95 * brown); c = mix(c, vec3(.013, .0105, .009) * (1. + 2.4 * k.b * k.b), black);
      float hot = ember * (.55 + .9 * k.b), crawl = smoothstep(.62, .80, texture(uNoise, l / 58. + uNow * .021).b) * smoothstep(3., 12., e) * smoothstep(64., 18., e); g = vec3(1., .235, .028) * (hot * 3.2 + crawl * 1.15 * (.6 + .4 * sin(uNow * 9. + k.r * 40.)));
      cov *= 1. - hole; }
    col = mix(col, c, cov); glow = mix(glow, g, cov); laid = max(laid, cov); }
  if (uSlit.x > 0.) { float a = p.y - uSlit.x, b = uSlit.y - p.y, in_ = slit(p); col *= 1. - step(0., a) * (.10 + .30 * laid) * exp(-a / 6.) - step(0., b) * (.05 + .13 * laid) * exp(-b / 2.4); bare *= 1. + .07 * (exp(-a * a / 1.6) + exp(-(b + 1.) * (b + 1.) / 1.6)); col = mix(bare, col, in_); glow *= in_; foot *= in_; }
  if (uDot.z > 0.) { float d = length(p - uDot.xy); col = mix(col, vec3(.52, .02, .008), uDot.z * clamp((2.7 - d) * uPr + .5, 0., 1.)); col = mix(col, vec3(.52, .02, .008), uDot.z * .5 * clamp((.55 - abs(d - 6.)) * uPr + .5, 0., 1.)); }
  if (uHot > 0.) {
    vec2 w = (texture(uNoise, p / 130. + vec2(0., uNow * 1.3)).rg - .5) * vec2(11., 7.) / uRes; vec4 H = texture(uHeat, uv + w); float near = textureLod(uHeat, uv, 4.6).r, wide = textureLod(uHeat, uv, 6.6).r, k = smoothstep(.10, .95, H.r * mix(1., .30 + .70 * smoothstep(22., 88., p.y), uBar));   /* the words along the top stay readable */
    vec3 lamp = mix(vec3(1.), vec3(.085, .080, .098), uDark), warm = vec3(1., .40, .115) * (near * 2.6 + wide * 5.4) * mix(1., mix(.30, 1., foot), uBar); col = col * (lamp + warm * uHot) + glow;
    col = mix(col, col * .55 + vec3(.010, .009, .009), min(.75, H.g * 1.1) * uHot); col += (vec3(1., .16, .015) * k * 1.15 + vec3(1., .50, .085) * k * k * k * 1.25 + vec3(1., .80, .42) * pow(k, 8.) * .42) * uHot;
    vec3 s = col / pow(1. + pow(col, vec3(3.)), vec3(1. / 3.)); col = mix(col, s, uHot); }
  o = vec4(srgb(clamp(col, 0., 1.)), 1.); }`;

const SPARK_V = `uniform vec4 uP[${SPARKS}]; uniform vec2 uRes; uniform float uPr; out float vA; void main(){ vec4 a = uP[gl_VertexID]; vA = a.z; gl_Position = vec4(a.x / uRes.x * 2. - 1., 1. - a.y / uRes.y * 2., 0., 1.); gl_PointSize = max(1., a.w * uPr * 5.); }`;
const SPARK_F = `in float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.; float c = smoothstep(.34, .10, d), g = exp(-d * d * 5.) - .0067; o = vec4((vec3(1., .80, .42) * c + vec3(1., .30, .05) * g * .55) * vA, 1.); }`;

export class Desk {
  constructor(canvas) {
    const gl = (this.gl = context(canvas)); this.noise = new Program(gl, NOISE); this.board = new Program(gl, FOLDER); this.rise = new Program(gl, HEAT); this.desk = new Program(gl, DESK); this.spark = new Program(gl, SPARK_F, SPARK_V);
    const x = gl.getExtension('WEBGL_debug_renderer_info'); this.gpu = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
    this.U = { box: new Float32Array(LAYERS * 4), at: new Float32Array(LAYERS * 4), more: new Float32Array(LAYERS * 4), fire: new Float32Array(LAYERS * SPOTS * 3), dot: new Float32Array(3), sparks: new Float32Array(SPARKS * 4), res: new Float32Array(2), size: new Float32Array(2) };
    this.slit = new Float32Array([-1, 1e5]); this.bar = 1; this.blank = texture(gl, null, { w: 1, h: 1, data: new Uint8Array(4) }); this.tex = new Map(); this.vao = gl.createVertexArray(); this.dry = true;
  }
  size(w, h, pr, fold, s) {
    const gl = this.gl, old = this.w === w && this.h === h && this.scarred ? this.folder : null; Object.assign(this, { w, h, pr, s }); this.U.res[0] = w; this.U.res[1] = h;
    if (!this.grain) { this.grain = target(gl, 512, 512, { wrap: gl.REPEAT, mip: true }); pass(gl, this.noise, {}, this.grain); gl.bindTexture(gl.TEXTURE_2D, this.grain.tex); gl.generateMipmap(gl.TEXTURE_2D); }
    const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight; if (!old) this.folder?.free(); this.folder = target(gl, W, H, { format: 'rgba8' });
    if (old) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, old.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.folder.fb); gl.blitFramebuffer(0, 0, old.w, old.h, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.LINEAR); gl.bindFramebuffer(gl.FRAMEBUFFER, null); old.free(); } else { pass(gl, this.board, { uRes: this.U.res, uPr: W / w, uFold: fold, uS: s, uNoise: this.grain }, this.folder); this.scarred = false; }
    this.heat?.free(); this.heat = pingpong(gl, Math.max(2, Math.round(w / 3)), Math.max(2, Math.round(h / 3)), { mip: true }); this.U.size[0] = this.heat.w; this.U.size[1] = this.heat.h; this.dry = true;
  }
  /** Bring the ink of a sheet up to date: only the strip that changed travels to the graphics card. */
  ink(sheet) {
    const gl = this.gl; let T = this.tex.get(sheet); const c = sheet.canvas; if (T && !sheet.dirty) return T; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    if (!T) { T = texture(gl, c); this.tex.set(sheet, T); } else { const [a, b, d, e] = sheet.dirty, q = sheet.q, x = Math.max(0, Math.floor(a * q)), y = Math.max(0, Math.floor(b * q)), w = Math.min(c.width, Math.ceil(d * q)) - x, h = Math.min(c.height, Math.ceil(e * q)) - y;
      if (w > 0 && h > 0) { gl.bindTexture(gl.TEXTURE_2D, T.tex); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); } }
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); sheet.dirty = null; return T;
  }
  drop(sheet) { const T = this.tex.get(sheet); if (T) { this.gl.deleteTexture(T.tex); this.tex.delete(sheet); } }

  /** layers from the bottom to the top: { sheet, x, y (middle), w, h, rot, lift, up, hole, crease, spots: [[x, y, t]] }. fire: { now, span, dur, hot, dark }. */
  draw(dt, time, layers, fire, dot, sparks) {
    const gl = this.gl, U = this.U, T = [this.blank, this.blank, this.blank]; for (let i = 0; i < LAYERS; i++) { const L = layers[i], k = i * 4; if (!L || L.gone) { U.at[k + 3] = -1; continue; } T[i] = this.ink(L.sheet); U.box[k] = L.x; U.box[k + 1] = L.y; U.box[k + 2] = L.w / 2; U.box[k + 3] = L.h / 2; U.at[k] = Math.cos(L.rot); U.at[k + 1] = Math.sin(L.rot); U.at[k + 2] = L.lift; U.at[k + 3] = 1; U.more[k] = L.up || 0; U.more[k + 1] = L.hole || 0; U.more[k + 2] = L.crease || 0;
      for (let j = 0; j < SPOTS; j++) { const f = L.spots[j], n = (i * SPOTS + j) * 3; if (f) { U.fire[n] = f[0]; U.fire[n + 1] = f[1]; U.fire[n + 2] = f[2]; } else U.fire[n + 2] = -1; } }
    const all = (this.all ??= { uRes: U.res, uBox: U.box, uAt: U.at, uMore: U.more, uFire: U.fire, uNoise: this.grain, uSize: U.size, uDot: U.dot, uSlit: this.slit }); all.uNoise = this.grain; all.uNow = fire.now; all.uSpan = fire.span; all.uDur = fire.dur; all.uTime = time; all.uS = this.s; all.uDt = dt; all.uBar = this.bar;
    if (fire.hot > 0) { all.uPrev = this.heat.read; pass(gl, this.rise, all, this.heat.write); this.heat.swap(); gl.bindTexture(gl.TEXTURE_2D, this.heat.read.tex); gl.generateMipmap(gl.TEXTURE_2D); this.dry = false; } else if (!this.dry) { for (const t of [this.heat.read, this.heat.write]) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } this.dry = true; }
    U.dot[0] = dot.x; U.dot[1] = dot.y; U.dot[2] = dot.a; all.uPr = gl.drawingBufferWidth / this.w; all.uDark = fire.dark; all.uHot = fire.hot; all.uFolder = this.folder; all.uHeat = this.heat.read; all.uT0 = T[0]; all.uT1 = T[1]; all.uT2 = T[2]; pass(gl, this.desk, all);
    if (sparks.length) { const P = U.sparks; for (let i = 0; i < SPARKS; i++) { const s = sparks[i], k = i * 4; if (s) { P[k] = s.x; P[k + 1] = s.y; P[k + 2] = Math.min(1, s.life * 2) * s.a; P[k + 3] = s.r; } else P[k + 2] = 0; } gl.bindVertexArray(this.vao); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this.spark.use().set({ uP: P, uRes: U.res, uPr: all.uPr }); gl.drawArrays(gl.POINTS, 0, Math.min(SPARKS, sparks.length)); gl.disable(gl.BLEND); }
  }
  /** Keep what the desk looks like now, without papers, as the new empty folder: burn marks stay. */
  scar(layers, fire) {
    const gl = this.gl, W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, next = target(gl, W, H, { format: 'rgba8' }); this.draw(0, 0, layers, { ...fire, hot: 0, dark: 0 }, { x: 0, y: 0, a: 0 }, []); pass(gl, this.desk, this.all, next); this.folder.free(); this.folder = next; this.scarred = true;
  }
}
