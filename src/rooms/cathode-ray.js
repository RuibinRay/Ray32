/*
 * CATHODE RAY: an old monitor that runs whatever you type.
 * Text lives in a small grid of characters. A beam pass turns it into scan lines, a phosphor pass lets them fade,
 * and the tube bends, masks and blooms the result. The monitor around it was modelled and rendered in Blender, once for
 * the light in the room and once for each of six fields of the screen, so here the case glows with whatever is on it.
 */
import { Stage, calm, params } from '../engine/stage.js';
import { room, start, el, typeset, reading } from '../engine/frame.js';
import { warm, context, final, HEAD, Program, pass, texture, target, pingpong, GLSL } from '../engine/gl.js';
import { clamp, rng, mod, smooth, damp, roomColor, noise } from '../engine/math.js';
import { ROOMS } from '../data.js';
import { layout, wordPaths } from '../glyphs.js';

/* ---------------------------------------------------------------- characters */
const EXTRA = '█▀▄▌▐░▒▓─│┌┐└┘├┤●↔▸·◆♥╱╲';
const CODE = new Map([...EXTRA].map((c, i) => [c, 128 + i]));
const code = (c) => CODE.get(c) ?? (c.charCodeAt(0) < 127 ? c.charCodeAt(0) : 63);
const OFF = 0, MAIN = 1, DIM = 2, HOT = 3, RED = 4, GOLD = 5, SKY = 6, PINK = 7, FAINT = 8, SPEC = 16;
const PHOSPHOR = { green: [0.13, 1.0, 0.33], amber: [1.0, 0.47, 0.05], white: [0.74, 0.9, 1.0], pink: [1.0, 0.25, 0.62] };

/* ---------------------------------------------------------------- shaders */
const BEAM = `
uniform sampler2D uCells, uAtlas, uPic; uniform vec2 uGrid, uRes; uniform vec3 uPal[48]; uniform float uPicA; uniform vec4 uPanel;
void main(){
  vec2 uv = gl_FragCoord.xy / uRes; uv.y = 1. - uv.y;
  vec2 g = uv * uGrid; ivec2 c = ivec2(g); vec2 f = g - vec2(c);
  vec4 k = texelFetch(uCells, c, 0) * 255.; float id = floor(k.r + .5), cov;
  if (id > 127.5 && id < 135.5) cov = id < 128.5 ? 1. : id < 129.5 ? step(f.y, .5) : id < 130.5 ? step(.5, f.y) : id < 131.5 ? step(f.x, .5) : id < 132.5 ? step(.5, f.x) : (id - 132.) * .25;
  else { vec2 a = (vec2(mod(id, 16.), floor(id / 16.)) + clamp(f, .02, .98)) / 16.; cov = textureGrad(uAtlas, a, vec2(uGrid.x / uRes.x / 16., 0.), vec2(0., uGrid.y / uRes.y / 16.)).r; cov = min(cov * 1.18, 1.); }
  if (k.a > 127.) cov = 1. - cov;
  vec3 pic = pow(max(texture(uPic, vec2(uv.x, 1. - uv.y)).rgb, 0.), vec3(2.)) * uPicA;
  float shade = uPanel.w > .5 ? smoothstep(uPanel.x - .03, uPanel.x + .05, uPanel.z > .5 ? 1. - uv.y : uv.x) : 1.;
  pic *= mix(uPanel.y, 1., shade) * (1. - k.b / 255.);
  o = vec4(mix(pic, uPal[int(k.g + .5)], cov), 1.);
}`;
const PHOS = `uniform sampler2D uNew, uOld; uniform vec3 uK; void main(){ ivec2 p = ivec2(gl_FragCoord.xy); o = vec4(max(texelFetch(uNew, p, 0).rgb, texelFetch(uOld, p, 0).rgb * uK - .0006), 1.); }`;
const DOWN = `uniform sampler2D uT; uniform vec2 uRes, uTx; uniform float uPad; void main(){ vec2 u = gl_FragCoord.xy / uRes; if (uPad > 0.) u = (u - .5) * uPad + .5; vec3 s = vec3(0.); for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec2 q = u + (vec2(x, y) - 1.5) * uTx; s += texture(uT, q).rgb * step(0., q.x) * step(q.x, 1.) * step(0., q.y) * step(q.y, 1.); } o = vec4(s / 16., 1.); }`;
const BLUR = `uniform sampler2D uT; uniform vec2 uD, uRes; void main(){ vec2 u = gl_FragCoord.xy / uRes; vec3 s = texture(uT, u).rgb * .204; s += (texture(uT, u + uD * 1.407).rgb + texture(uT, u - uD * 1.407).rgb) * .304; s += (texture(uT, u + uD * 3.294).rgb + texture(uT, u - uD * 3.294).rgb) * .094; o = vec4(s, 1.); }`;
const FLUX = `uniform sampler2D uOld; uniform vec2 uRes, uAt; uniform float uPull, uKeep, uAsp; void main(){ vec2 u = gl_FragCoord.xy / uRes; vec4 m = texture(uOld, u) * uKeep; vec2 d = (u - uAt) * vec2(uAsp, 1.); float g = exp(-dot(d, d) * 22.); vec2 want = (vec2(-d.y, d.x) * 1.5 - d * .9) * g; m.xy += (want - m.xy) * uPull * g; m.z += (g - m.z) * uPull * g; o = m; }`;

const TUBE = `
const float R = 5.4, APEX = .04;
/* where the line of sight meets the glass, a shallow piece of a ball */
bool glass(vec3 e, vec3 d, out vec3 p, out vec3 n){ vec3 c = vec3(0., 0., APEX - R), q = e - c; float a = dot(d, d), b = dot(q, d), k = b * b - a * (dot(q, q) - R * R); if (k < 0.) return false; p = e + d * ((-b - sqrt(k)) / a); n = (p - c) / R; return true; }`;

const VIEW = `
uniform sampler2D uPhos, uB1, uB2, uB3, uFlux, uBase, uSkin, uLa, uLb, uZone; uniform vec2 uC, uH, uRes, uPow; uniform vec4 uRect; uniform float uS, uLines, uTime, uDeg, uTear, uRoll, uMask, uPitch, uLed, uGain, uShade, uDot; uniform vec3 uE, uHead; uniform vec2 uLedAt;
${GLSL.hash}${GLSL.tone}${TUBE}
const float PAD = 1.3;
vec3 soft(sampler2D s, vec2 r){ return texture(s, (r - .5) / PAD + .5).rgb; }
vec3 beam(vec2 r){
  /* rebuild every scan line as a soft beam that swells where it is bright */
  float y = r.y * uLines, c = floor(y); vec3 s = vec3(0.); float fade = smoothstep(1.5, 2.5, uPitch);
  for (int i = -1; i <= 1; i++) { float l = c + .5 + float(i); vec3 q = texture(uPhos, vec2(r.x, l / uLines)).rgb; float d = y - l; vec3 w = mix(vec3(.34), vec3(.62), clamp(q, 0., 1.)); s += q * mix(vec3(max(0., 1. - abs(d))), exp(-d * d / (w * w)) * 1.12, fade); }
  return s;
}
void main(){
  vec2 st = gl_FragCoord.xy / uRes, X = (gl_FragCoord.xy - uC) / uS; vec3 d = normalize(vec3(X, 0.) - uE);
  /* the case: its own light, plus what each of six fields of the picture throws on it, plus the picture mirrored in it */
  vec2 at = (X - uRect.xy) / (uRect.zw - uRect.xy); vec4 a = texture(uBase, at), la = texture(uLa, at), lb = texture(uLb, at); a *= a; la *= la; float mir = a.a * .6;
  vec3 fall = texelFetch(uZone, ivec2(0, 0), 0).rgb * la.x + texelFetch(uZone, ivec2(1, 0), 0).rgb * la.y + texelFetch(uZone, ivec2(2, 0), 0).rgb * la.z + texelFetch(uZone, ivec2(0, 1), 0).rgb * la.w + texelFetch(uZone, ivec2(1, 1), 0).rgb * lb.x * lb.x + texelFetch(uZone, ivec2(2, 1), 0).rgb * lb.y * lb.y;
  vec3 sk = texture(uSkin, at).rgb; vec3 col = a.rgb * .66 + sk * sk * 4. * fall * .9 * uGain * 1.6;
  if (mir > .0004) col += (soft(uB1, lb.zw) * .45 + soft(uB2, lb.zw) * .55) * mir * uGain;
  vec3 p, n; float cover = 0.;
  if (glass(uE, d, p, n)) { float s = max(p.z + .2, 0.) * .27; vec2 q = abs(p.xy) - uH - s + .12 + s; cover = clamp(.5 - (length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .12 - s) * uS, 0., 1.); }
  if (cover > .001) {
    vec3 in2 = refract(d, n, 1. / 1.5); vec2 q = (p + in2 * (.075 / -in2.z)).xy / uH, r = q / vec2(.965, .955) * .5 + .5;
    /* magnets pull the beam aside and make it land on the wrong colour */
    vec4 fx = texture(uFlux, r); float A = uDeg; vec2 wob = vec2(sin(r.y * 8. + uTime * 61.) + .6 * sin(r.y * 21. - uTime * 83.), cos(r.x * 7. - uTime * 57.)) * A * .034; r += fx.xy * .55 + wob + (r - .5) * A * .10 * sin(uTime * 71.);
    r.x += uTear * (hash12(vec2(floor(r.y * uLines / 3.), floor(uTime * 60.))) - .5) * .06 + uTear * .02 * sin(r.y * 30. + uTime * 40.); r.y = r.y + uRoll; r.y = uRoll != 0. ? fract(r.y) : r.y;
    vec2 f = (r - .5) / max(uPow, vec2(.004)) + .5; float edge = max(abs(f.x - .5), abs(f.y - .5));
    vec2 ed = smoothstep(vec2(.5), vec2(.4965), abs(f - .5)); vec3 pic = vec3(0.);
    if (ed.x * ed.y > 0.) { vec2 cv = (q * q * q) * .0011; vec3 g = beam(f); pic = vec3(beam(f + vec2(cv.x + .0004, 0.)).r, g.g, beam(f - vec2(cv.x + .0004, 0.)).b) * ed.x * ed.y; }
    float lift = min(1. / sqrt(uPow.x * uPow.y), 9.);
    float inb = step(edge, .63); vec3 near = soft(uB1, f) * inb, wide = soft(uB2, f) * inb; pic *= lift;
    float s = clamp(fx.z * .95 + A * (.5 + .5 * sin(r.x * 6. + r.y * 5. + uTime * 23.)) * 1.1, 0., 1.);
    vec3 all = pic + near * .30 * lift + wide * .16 * lift; vec3 w1 = all.gbr, w2 = all.brg; all = mix(all, s < .5 ? mix(all, w1, s * 2.) : mix(w1, w2, s * 2. - 1.), smoothstep(0., .25, s));
    /* aperture mask: thin stripes of red, green and blue, with bridges */
    vec2 px = gl_FragCoord.xy; float col3 = mod(floor(px.x), 3.), row = mod(floor(px.y) + step(3., mod(px.x, 6.)) * 3., 6.); vec3 mk = vec3(col3 < .5, col3 > .5 && col3 < 1.5, col3 > 1.5); mk = mix(vec3(1.), mk * 2.1 + .22, uMask) * (row < 1. ? 1. - uMask * .45 : 1.);
    all *= mk; float hum = 1. + .035 * smoothstep(.75, 1., sin(r.y * 3.1 + uTime * .55)); all *= hum;
    vec3 out1 = all * uGain * (1. - .32 * dot(q * q, q * q) * .5) * uPow.x / max(uPow.x, .0001);
    float dead = smoothstep(.0, .03, 1. - max(abs(q.x), abs(q.y)));
    vec3 g0 = vec3(.0016, .0022, .0022); out1 = out1 * mix(.35, 1., dead) + g0;
    if (uDot > 0.) { vec2 dd = (r - .5) * uH * 2.; float d2 = dot(dd, dd); out1 += uDot * vec3(.72, 1., .84) * (exp(-d2 * 5200.) * 5. + .0011 / (d2 + .0016) + .012 * exp(-d2 * 9.)); }
    /* the room, seen in the glass */
    vec3 rf = reflect(normalize(p - uE - uHead), n); float F = .035 + .5 * pow(1. - max(dot(-d, n), 0.), 5.); vec2 wq = (p + rf * ((7. - p.z) / max(rf.z, .05))).xy; vec2 wd = abs(wq - vec2(-3.1, 1.7)) - vec2(1.25, 1.6);
    float win = smoothstep(.22, -.22, max(wd.x, wd.y)) * (.35 + .65 * smoothstep(-.7, .7, sin(wq.y * 12.))) * smoothstep(.0, .16, abs(wq.x + 3.1)); float lamp = exp(-dot(wq - vec2(3.4, .2), wq - vec2(3.4, .2)) * .6);
    out1 += F * (win * vec3(.55, .78, 1.05) * .40 + lamp * vec3(1., .55, .22) * .30 + .004);
    col = mix(col, out1, cover);
  }
  /* glare: light that strays on the way to your eye */
  vec2 g = X / uH / vec2(.965, .955) * .5 + .5; vec2 o1 = max(abs(g - .5) - .5, 0.) * uH; vec3 veil = soft(uB3, clamp(g, .04, .96)) * exp(-length(o1) * 3.4) * .055 * min(uPow.x * uPow.y * 4. + .2, 1.); col += veil;
  vec2 ld = (X - uLedAt); col += uLed * vec3(.2, 1., .35) * (smoothstep(.0125, .009, length(ld)) * 1.2 + .00016 / (dot(ld, ld) + .0011));
  vec2 vv = st - .5; col *= 1. - dot(vv, vv) * .5; if (uShade > 0.) col *= mix(1., .16, smoothstep(uShade + .06, uShade - .10, st.y));
  col = 1. - exp(-col * 1.55); col = srgb(col); o = vec4(col + (hash12(gl_FragCoord.xy + fract(uTime) * 53.) - .5) / 220., 1.);
}`;

/* nine grey pictures in one file become two textures, and the strength of the mirror image goes in with the base */
const PACK = `uniform sampler2D uA, uB; uniform vec2 uRes; uniform int uWhat; float f(float k, vec2 u){ u = clamp(u, vec2(.0006), vec2(.9994)); return texture(uA, vec2((mod(k, 3.) + u.x) / 3., 1. - (floor(k / 3.) + 1. - u.y) / 3.)).r; }
void main(){ vec2 u = gl_FragCoord.xy / uRes; o = uWhat == 0 ? vec4(texture(uB, u).rgb, f(8., u)) : uWhat == 1 ? vec4(f(0., u), f(1., u), f(2., u), f(3., u)) : vec4(f(4., u), f(5., u), f(6., u), f(7., u)); }`;
/* the average colour of six fields of the picture */
const ZONE = `uniform sampler2D uT; void main(){ vec2 c = floor(gl_FragCoord.xy); vec3 s = vec3(0.); for (int y = 0; y < 6; y++) for (int x = 0; x < 6; x++) { vec2 r = (c + (vec2(x, y) + .5) / 6.) / vec2(3., 2.); s += texture(uT, (r - .5) / 1.3 + .5).rgb; } o = vec4(s / 36., 1.); }`;

/* one white ray in, every colour out */
const LOGO = `
uniform vec2 uRes, uMid; uniform float uAsp, uAge, uScale; uniform sampler2D uWord;
vec3 hue(float x){ x = clamp(x, 0., 1.); return clamp(vec3(smoothstep(.62, .28, x) + smoothstep(.86, 1., x) * .55, smoothstep(.12, .38, x) * smoothstep(.80, .56, x), smoothstep(.5, .72, x)), 0., 1.) * 1.15; }
float seg(vec2 p, vec2 a, vec2 b){ vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)); }
void main(){
  vec2 uv = (gl_FragCoord.xy / uRes - uMid) * 2. * vec2(uAsp, 1.), w = uv / uScale; /* w: word units, x -1.205..1.205, y -.5..5 */
  vec2 k = vec2(w.x / 2.41 + .5, .5 - w.y); vec3 c = vec3(0.); float m = k.x > 0. && k.x < 1. && k.y > 0. && k.y < 1. ? texture(uWord, k).r : 0.;
  float g = clamp(uAge * 1.6 - k.x * .5, 0., 1.); c += vec3(.16, .82, .36) * m * g * g;
  vec2 A = vec2(-4., -.62), B = vec2(-.196, -.108), C = vec2(.462, -.128); float t1 = clamp((uAge - .35) * 3.2, 0., 1.), t2 = clamp((uAge - .66) * 7., 0., 1.), t3 = clamp((uAge - .8) * 2.6, 0., 1.);
  float d = seg(w, A, mix(A, B, t1)); c += vec3(1.) * (smoothstep(.017, .009, d) * 1.1 + .0016 / (d * d + .003)) * step(.001, t1);
  if (t2 > 0.) { d = seg(w, B, mix(B, C, t2)); c = mix(c, vec3(1.), smoothstep(.016, .008, d) * .85); }
  if (t3 > 0. && w.x > C.x - .02) { vec2 q = w - C; float a = (-.055 - q.y / max(q.x, .001)) / .40; float s = smoothstep(-.015, .02, a) * smoothstep(1.015, .98, a) * step(q.x, t3 * 4.); c = mix(c, hue(a), s * .96); }
  o = vec4(c, 1.);
}`;

/* what every shader typed here may use */
const PRE = `uniform vec2 uRes, uMid, mouse; uniform float uAsp, uZoom, t, uNum; uniform int uInt;
vec2 uv; vec3 color;
#define res uRes
#define iTime t
#define iResolution vec3(uRes, 1.)
#define iMouse vec4(mouse, 0., 0.)
mat2 rot(float a){ float s = sin(a), c = cos(a); return mat2(c, s, -s, c); }
vec3 hue(float x){ return pow(.5 + .5 * cos(6.2832 * (x + vec3(0., .67, .33))), vec3(1.25)); }
float rnd(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(rnd(i), rnd(i+vec2(1,0)), f.x), mix(rnd(i+vec2(0,1)), rnd(i+vec2(1,1)), f.x), f.y); }
#define main user
`;
const POST = `
#undef main
void main(){ uv = (gl_FragCoord.xy / uRes - uMid) * 2. * vec2(uAsp, 1.) * uZoom; color = vec3(0.); user(); o = vec4(clamp(color, 0., 4.), 1.); }`;

const EXAMPLES = [
  { name: 'petals', src: `// drag any number sideways
void main() {
  float petals = 7.;
  float r = length(uv);
  float a = atan(uv.y, uv.x);
  for (int i = 0; i < 9; i++) {
    float k = float(i);
    float w = cos(a * petals + k + t);
    float d = r - 0.06 * k - 0.08 * w;
    color += hue(k * 0.07 + t * 0.05)
           * 0.008 / abs(d);
  }
}` },
  { name: 'silk', src: `// a sheet folded over itself
void main() {
  vec2 p = uv * 1.6;
  for (int i = 1; i < 7; i++) {
    float k = float(i);
    p.x += 0.7 / k * sin(k*p.y + t*0.4);
    p.y += 0.7 / k * cos(k*p.x + t*0.3);
  }
  float s = sin(p.x * 2.0 + p.y);
  color = hue(p.y * 0.12 + 0.55);
  color *= 0.25 + 0.75 * s * s;
}` },
  { name: 'wires', src: `// a ray walks through a net of light
void main() {
  vec3 d = normalize(vec3(uv, 0.9));
  d.xy *= rot(t * 0.15);
  float z = 0.1;
  for (int i = 0; i < 60; i++) {
    vec3 p = vec3(1.6, 0.0, t) + d * z;
    vec2 g = vec2(dot(sin(p), cos(p.yzx)),
                  dot(cos(p), sin(p.yzx)));
    float w = length(g) * 0.4;
    color += hue(z * 0.07 + 0.45)
           * 0.0009 / (w * w + 0.0012)
           * exp(-z * 0.2);
    z += w * 0.6 + 0.02;
  }
}` },
  { name: 'tiles', src: `// one arc, turned at random
void main() {
  vec2 p = uv * 3.2 * rot(0.4);
  p.y += t * 0.35;
  vec2 id = floor(p), f = fract(p);
  if (rnd(id) > 0.5) f.x = 1.0 - f.x;
  float a = abs(length(f) - 0.5);
  float b = abs(length(f - 1.0) - 0.5);
  float d = min(a, b);
  float pulse = sin(d * 40.0 - t * 4.0);
  color = hue(length(uv) * 0.3 - t*0.1);
  color *= smoothstep(0.24, 0.2, d);
  color *= 0.55 + 0.45 * pulse;
}` },
];

/* ---------------------------------------------------------------- the room */
/* pictures are unpacked away from the page's own thread, so that nothing stands still meanwhile; bottom row first, as WebGL wants them */
const photo = async (src) => { const r = await fetch(src); if (!r.ok) throw new Error('missing ' + src); return createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); };
/* waits until the graphics chip has caught up; asking it anything earlier would stop the page */
const settle = async (gl) => { const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); for (let i = 0; i < 900 && gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED; i++) await new Promise((ok) => setTimeout(ok, 10)); gl.deleteSync(f); };

start(async () => {
  const { ui, sound, hint, me } = room();
  window.__ready = false;
  const stage = new Stage({ dpr: 2, budget: 3.6, min: 0.5 }), gl = context(stage.canvas), P = stage.pointer, cv = stage.canvas, clean = params.has('clean');
  cv.setAttribute('aria-label', 'An old computer monitor'); cv.style.cursor = 'text';
  await typeset(["500 48px 'Spline Sans Mono'"]);

  /* ---- glyphs */
  const CW = 40, CH = 80, sheet = document.createElement('canvas'); sheet.width = CW * 16; sheet.height = CH * 16;
  { const c = sheet.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, sheet.width, sheet.height); c.fillStyle = c.strokeStyle = '#fff'; c.font = `500 ${CW / 0.6}px 'Spline Sans Mono', Consolas, monospace`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineWidth = 7;
    const at = (i, f) => { c.save(); c.translate((i % 16) * CW, Math.floor(i / 16) * CH); c.beginPath(); c.rect(0, 0, CW, CH); c.clip(); c.beginPath(); f(); c.restore(); };
    for (let i = 33; i < 127; i++) at(i, () => c.fillText(String.fromCharCode(i), CW / 2, CH * 0.735));
    const L = (...p) => { p.forEach(([x, y], i) => (i ? c.lineTo(x * CW, y * CH) : c.moveTo(x * CW, y * CH))); c.stroke(); };
    const draw = { '─': () => L([0, .5], [1, .5]), '│': () => L([.5, 0], [.5, 1]), '┌': () => L([1, .5], [.5, .5], [.5, 1]), '┐': () => L([0, .5], [.5, .5], [.5, 1]), '└': () => L([1, .5], [.5, .5], [.5, 0]), '┘': () => L([0, .5], [.5, .5], [.5, 0]), '├': () => { L([.5, 0], [.5, 1]); L([.5, .5], [1, .5]); }, '┤': () => { L([.5, 0], [.5, 1]); L([0, .5], [.5, .5]); },
      '●': () => { c.arc(CW / 2, CH / 2, CW * .36, 0, 7); c.fill(); }, '↔': () => { L([.05, .5], [.95, .5]); L([.3, .38], [.05, .5], [.3, .62]); L([.7, .38], [.95, .5], [.7, .62]); }, '▸': () => { c.moveTo(CW * .2, CH * .3); c.lineTo(CW * .85, CH * .5); c.lineTo(CW * .2, CH * .7); c.fill(); }, '·': () => { c.arc(CW / 2, CH / 2, CW * .13, 0, 7); c.fill(); }, '◆': () => { c.moveTo(CW * .5, CH * .28); c.lineTo(CW * .95, CH * .5); c.lineTo(CW * .5, CH * .72); c.lineTo(CW * .05, CH * .5); c.fill(); }, '♥': () => { c.arc(CW * .3, CH * .42, CW * .24, 0, 7); c.arc(CW * .7, CH * .42, CW * .24, 0, 7); c.fill(); c.beginPath(); c.moveTo(CW * .08, CH * .47); c.lineTo(CW * .92, CH * .47); c.lineTo(CW * .5, CH * .72); c.fill(); }, '╱': () => L([0, 1], [1, 0]), '╲': () => L([0, 0], [1, 1]) };
    for (const [k, f] of Object.entries(draw)) at(CODE.get(k), f); }
  const atlas = texture(gl, sheet, { mip: true });
  const wordTex = (() => { const c = document.createElement('canvas'); c.width = 964; c.height = 400; const x = c.getContext('2d'), w = wordPaths('RAY'); x.fillStyle = '#000'; x.fillRect(0, 0, 964, 400); x.fillStyle = '#fff'; x.scale(4, 4); for (const g of w.items) { x.save(); x.translate(g.x, 0); x.fill(g.path); x.restore(); } return texture(gl, c, { mip: true }); })();

  /* ---- programs */
  const G = { beam: new Program(gl, BEAM), phos: new Program(gl, PHOS), down: new Program(gl, DOWN), blur: new Program(gl, BLUR), flux: new Program(gl, FLUX), view: new Program(gl, VIEW), pack: new Program(gl, PACK), zone: new Program(gl, ZONE), logo: new Program(gl, LOGO) };

  /* ---- the character grid */
  let cols = 64, rows = 24, lines = 264, cells = new Uint8Array(cols * rows * 4), cellTex = null, beamT = null, phos = null, picT = null; const LPR = 12, WIDE = 1024;
  const mips = [[256, 192], [96, 72], [24, 18]].map(([w, h]) => pingpong(gl, w, h)), flux = pingpong(gl, 64, 48), zones = target(gl, 3, 2, { filter: gl.NEAREST });
  const mode = (c, r) => {
    if (c === cols && r === rows && beamT) return;
    cols = c; rows = r; lines = r * LPR; cells = new Uint8Array(c * r * 4);
    cellTex && gl.deleteTexture(cellTex.tex); beamT?.free(); phos?.free(); picT?.free();
    cellTex = texture(gl, null, { w: c, h: r, filter: gl.NEAREST }); beamT = target(gl, WIDE, lines); phos = pingpong(gl, WIDE, lines); picT = target(gl, 640, Math.max(lines, 300));
  };
  const put = (x, y, ch, fg = MAIN, dark = 0, inv = 0) => { if (x < 0 || y < 0 || x >= cols || y >= rows) return; const i = (y * cols + x) * 4; cells[i] = typeof ch === 'number' ? ch : code(ch); cells[i + 1] = fg; cells[i + 2] = dark; cells[i + 3] = inv ? 255 : 0; };
  const text = (x, y, s, fg = MAIN, dark = 0, inv = 0) => { let i = 0; for (const ch of s) put(x + i++, y, ch, fg, dark, inv); return x + i; };
  const wipe = (dark = 0) => { for (let i = 0; i < cells.length; i += 4) { cells[i] = 32; cells[i + 1] = MAIN; cells[i + 2] = dark; cells[i + 3] = 0; } };

  /* ---- where the monitor stands */
  const V = { S: 280, cx: 720, cy: 350, h: [4 / 3, 1], e: [0, .7, 5.6], case: [.33, .27, .5], knob: [0, 1] };
  let plate = null; const plates = {}, RECT = { wide: [-4.4, -2.8, 4.4, 1.6], tall: [-1.7, -2.8, 1.7, 2.1] };
  const fetchPlate = (kind) => (plates[kind] ||= (async () => {
    const [b, k, l] = await Promise.all(['base', 'skin', 'light'].map((f) => photo(`../assets/cathode-ray/${kind}-${f}.webp`))); await settle(gl); await warm(); const W = b.width, H = b.height, [B, skin, L] = [b, k, l].map((m) => { const t = texture(gl, m); m.close(); return t; });
    const make = (what, w, h) => { const t = target(gl, w, h, { format: 'rgba8' }); pass(gl, G.pack, { uA: L, uB: B, uRes: [w, h], uWhat: what }, t); return t; }, out = { kind, rect: RECT[kind], base: make(0, W, H), skin, la: make(1, W >> 1, H >> 1), lb: make(2, W >> 1, H >> 1) };
    gl.deleteTexture(B.tex); gl.deleteTexture(L.tex); return out;
  })());
  const knobs = {};
  const layoutRoom = () => {
    const w = stage.w, h = stage.h, half = w <= 540 && h < 520 && !clean, tall = h > w * 1.05 && !half, lab = document.querySelector('.label')?.getBoundingClientRect(), has = lab && lab.height > 0;
    const top = tall ? (clean ? h * .16 : 136) : clean ? h * .12 : Math.max(74, h * .09), bottom = has ? Math.min(lab.top - (tall ? 44 : 28), h * .82) : tall ? h * .80 : h * .84;
    V.h = [tall ? .75 : 4 / 3, 1]; let S = Math.min((bottom - top) / 2, tall ? (w - 26) / 2 / V.h[0] : (w * .40) / V.h[0]);
    V.S = S; V.cx = w / 2; V.cy = tall ? top + S : (top + bottom) / 2; V.e = [0, .7, 5.6]; V.flat = !tall && !clean && h < 520;
    /* a phone on its side: the monitor stands beside the title and takes the whole height above the chips */
    if (V.flat) { const free = has ? lab.right + 16 : 16; S = Math.max(50, Math.min((h - 128) / 2.77, (w - free - 16) / 3.33)); V.S = S; V.cy = 50 + 1.27 * S; V.cx = free + 1.663 * S + (w - free - 16 - 3.33 * S) * .4;
      if (half) { S = Math.max(50, Math.min((h - 124) / 2.27, (w - 8) / 3.33)); V.S = S; V.cy = 50 + 1.27 * S; V.cx = w / 2; } }   /* half a phone, the keyboard has the rest: the glass takes everything above the commands */
    V.case = [.33, .27, tall ? .62 : .5]; V.tall = tall; V.shade = tall && has ? 1 - (lab.top - 6) / h : 0;
    V.knob = [V.h[0] + .06 - .74, .74];
    const wantC = clamp(Math.round(V.h[0] * 2 * S / 11.6), 32, 68), wantR = Math.round(wantC / V.h[0] * .5); V.shell = [wantC, wantR]; V.code = tall ? [42, 28] : V.flat ? [42, 16] : [Math.round(wantC * 1.1), Math.round(wantR * 1.1)];
    const ky = -1 - V.case[2] * .55 + .022, x1 = V.knob[0] + V.knob[1], z = 5.6 / (5.6 - .22), at = (x) => [V.cx + x * z * S, V.cy - (V.e[1] + (ky - V.e[1]) * z) * S];
    knobs.power = at(x1 - .125); knobs.degauss = at(x1 - .345); knobs.hold = at(x1 - .58); knobs.color = at(x1 - .8); V.led = [(x1 - .235) * z, V.e[1] + (ky - V.e[1]) * z];
    for (const [k, b] of Object.entries(hard)) { b.style.left = knobs[k][0] + 'px'; b.style.top = knobs[k][1] + 'px'; b.hidden = tall || S < 150; }
    fetchPlate(tall ? 'tall' : 'wide').then((x) => { if (x.kind === (V.tall ? 'tall' : 'wide')) plate = x; }); prog?.resize?.();
  };
  /* a place on the page to a place on the picture, 0 to 1 */
  const onTube = (px, py) => { const E = V.e, d = [(px - V.cx) / V.S - E[0], (V.cy - py) / V.S - E[1], -E[2]], R = 5.4, q = [E[0], E[1], E[2] - .04 + R], a = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, b = q[0] * d[0] + q[1] * d[1] + q[2] * d[2], k = b * b - a * (q[0] ** 2 + q[1] ** 2 + q[2] ** 2 - R * R); if (k < 0) return null; const s = (-b - Math.sqrt(k)) / a, l = Math.sqrt(a), n = (q[2] + d[2] * s) / R; return [0, 1].map((i) => { const p = E[i] + d[i] * s, u = (p + d[i] / l / 1.5 * .075) / V.h[i] / [.965, .955][i] * .5 + .5; return i ? 1 - u : u; }); };
  const cellAt = (px, py) => { const u = onTube(px, py); if (!u || u[0] < 0 || u[1] < 0 || u[0] >= 1 || u[1] >= 1) return null; return [Math.floor(u[0] * cols), Math.floor(u[1] * rows), u]; };

  /* ---- the state of the tube */
  const T = { pow: [0, 0], on: 0, off: -1, deg: 0, tear: 0, roll: 0, pic: null, picA: 0, panel: [0, 1, 0, 0], ink: [...PHOSPHOR.green], to: PHOSPHOR.green, mid: [.5, .5], started: false, cold: 0 };
  const pal = new Float32Array(48 * 3), setPal = (i, c, k = 1) => { for (let j = 0; j < 3; j++) pal[i * 3 + j] = c[j] * k; };
  setPal(RED, [1, .09, .06]); setPal(GOLD, [1, .56, .08]); setPal(SKY, [.12, .62, 1]); setPal(PINK, [1, .22, .6]); for (let i = 0; i < 32; i++) setPal(SPEC + i, roomColor(i).map((v) => Math.pow(v, 1.25)), 1);
  const repaint = () => { const c = T.ink; setPal(MAIN, c, .92); setPal(DIM, c, .3); setPal(HOT, c.map((v) => v * .45 + .75)); setPal(FAINT, c, .12); };

  /* ---- sounds */
  const S = {
    key: () => { sound.noise({ f: 2600 + Math.random() * 900, q: 1.2, d: 0.028, g: 0.09 }); sound.tone({ f: 190, to: 120, d: 0.03, g: 0.05 }); },
    enter: () => { sound.noise({ f: 1500, q: .9, d: 0.05, g: 0.13 }); sound.tone({ f: 140, to: 90, d: 0.05, g: 0.08 }); },
    beep: (f = 880, d = .09) => sound.tone({ f, type: 'square', d, g: 0.045, lp: 2400 }),
    thunk: () => { sound.tone({ f: 92, to: 47, d: .9, g: .42 }); sound.tone({ f: 51, to: 49, type: 'triangle', d: 1.5, g: .22 }); sound.noise({ f: 180, to: 70, d: .5, g: .2, type: 'lowpass' }); },
    off: () => { sound.noise({ f: 5200, to: 700, d: .28, g: .10, q: 3 }); sound.tone({ f: 1900, to: 60, d: .34, g: .08 }); sound.noise({ f: 900, d: .03, g: .2 }); }, on: () => { sound.noise({ f: 800, d: .03, g: .2 }); sound.tone({ f: 70, to: 118, d: .5, g: .16 }); sound.noise({ f: 7000, to: 9000, d: .5, g: .02, q: 6 }); },
  };
  const degauss = () => { T.deg = 1; T.fade = 1; S.thunk(); };

  /* ---------------------------------------------------------------- the shell */
  const live = el('div', { className: 'sr', 'aria-live': 'polite' }), ta = el('textarea', { className: 'crt-keys', autocapitalize: 'off', autocomplete: 'off', spellcheck: false, 'aria-label': 'Terminal. Type a command and press Enter.' }); ta.setAttribute('autocorrect', 'off');
  const sh = { log: [], wait: [], line: '', caret: 0, hist: [], h: 0, said: 0, quick: 0 }; let prog = null, blink = 0, dirty = true;
  const say = (...a) => { for (const s of a) sh.wait.push(typeof s === 'string' ? [{ s, c: MAIN }] : s); dirty = true; };
  const seg = (s, c = MAIN, go) => ({ s, c, go });
  const wrap = (s, w = cols - 2) => { const out = []; let l = ''; for (const word of s.split(' ')) { if ((l + ' ' + word).trim().length > w) { out.push(l); l = word; } else l = (l + ' ' + word).trim(); } out.push(l); return out; };
  const tell = (s, c = MAIN) => { for (const l of wrap(s)) say([seg(l, c)]); live.textContent = s; };
  const small = () => cols < 48;

  const quit = () => { if (!prog) return; const p = prog; prog = null; p.end?.(); T.pic = null; T.panel = [0, 1, 0, 0]; mode(...V.shell); T.tear = .5; hint(me.hint); cv.style.cursor = 'text'; if (pilot === null) ta.value = sh.line = ''; sh.caret = 0; wipe(); dirty = true; };
  const run = (p) => { if (prog) quit(); prog = p; T.pic = null; T.tear = Math.max(T.tear, .5); p.begin?.(); dirty = true; };
  const names = () => Object.keys(CMD).filter((k) => !CMD[k].secret);
  const find = (q) => { q = q.toLowerCase().trim().replace(/^room\s+/, ''); if (/^\d+$/.test(q)) return ROOMS[+q]; const f = q.replace(/[\s_-]/g, ''); return ROOMS.find((r) => r.id.replace(/-/g, '') === f) || ROOMS.find((r) => ALIAS[r.id]?.split(' ').includes(f)) || (f.length > 2 && ROOMS.find((r) => r.id.replace(/-/g, '').startsWith(f))); };
  const ALIAS = { 'x-ray': 'ninja mask skull', foray: 'fly flight scroll', rayon: 'cloth satin silk', fray: 'knit wool yarn knitting', raygun: 'game gun saucers ufo arcade shoot', pray: 'wish lantern lanterns lake', respray: 'web webdesign landing', tray: 'box town world', sunray: 'sun sky', raytrace: 'product lamp', 'ray-floret': 'daisies flowers flower field', crayon: 'draw toy wax', raymarch: 'slime', raycast: 'maze hedge', brayer: 'print ink poster', defray: 'app bill phone', stingray: 'lagoon fish water sea', moray: 'eel stripes', rayleigh: 'liquid fluid', float32array: 'brain network neural ai number', astray: 'globe snow snowglobe', 'electric-ray': 'plasma', array: 'music drum beat sequencer', 'cosmic-ray': 'blackhole hole space', disarray: 'blocks shadow shadows', portray: 'sand grains particles', grayscale: 'film camera halftone', betray: 'privacy data', stray: 'cat', spray: 'paint wall graffiti', hooray: 'end balloons party' };
  const go = (r) => { say([seg('opening '), seg(r.word, SPEC + r.i)]); sh.leave = .55; S.beep(1320, .05); stage.after(.42, () => { T.off = 0; S.off(); }); stage.after(.95, () => { if (!stage.pointer || !clean) location.href = r.id === me.id ? '#' : r.id + '.html'; }); };

  const CMD = {
    help: { say: 'this list', f: () => {
      const L = [['help', 'this list'], ['ls', 'the 32 rooms'], ['open', 'open slime, open 7'], ['edit', 'write a shader, live'], ['ray', 'one ray, all colours'], ['draw', 'paint with letters'], ['life', 'cells live and die'], ['snake', 'eat R, A, Y'], ['rain', 'hold the umbrella'], ['color', 'green, amber, white'], ['degauss', 'shake the magnets'], ['whoami', 'who is asking'], ['clear', 'tidy up'], ['off', 'try it']];
      say(''); const row = ([a, b]) => [seg(small() ? a.padEnd(8) : ' ' + a.padEnd(9), HOT, a === 'open' || a === 'color' ? null : a), seg(b, MAIN)];
      if (small()) L.forEach((l) => say(row(l))); else for (let i = 0; i < 7; i++) { const a = row(L[i]), used = a[0].s.length + a[1].s.length; say([...a, seg(' '.repeat(Math.max(1, (cols >> 1) - used))), ...row(L[i + 7])]); }
      say(''); say([seg(' Or a formula: ', DIM), seg('sin(x*8+t)', GOLD, 'sin(x*8+t)')]); tell(' Press on the glass and hold. The pointer is a magnet.', DIM); live.textContent = 'Commands: ' + L.map((l) => l.join(', ')).join('; '); } },
    ls: { say: 'the rooms', f: () => { const n = small() ? 2 : 3, per = Math.ceil(32 / n), w = Math.floor((cols - 1) / n); say(''); for (let y = 0; y < per; y++) say(Array.from({ length: n }, (_, x) => { const r = ROOMS[x * per + y]; const k = small() ? 12 : w - 4; return r ? [seg((small() ? '' : ' ') + r.index + ' ', DIM), seg(r.word.padEnd(k), SPEC + r.i, 'open ' + r.id)] : []; }).flat()); live.textContent = 'Rooms: ' + ROOMS.map((r) => r.word).join(', '); } },
    open: { f: (a) => { if (!a) return tell('Open what? Try: open slime, open 7, open cosmic ray.'); const r = find(a); if (!r) return tell(`There is no room called ${a}. ls shows all 32.`); if (r.id === me.id) return tell('You are in it.'); go(r); } },
    edit: { f: (a) => run(editor(a)) },
    ray: { f: () => run({ name: 'ray', t0: stage.t, begin() { T.pic = 'logo'; T.t0 = stage.t; T.mid = [.5, .54]; S.beep(660, .3); }, frame() { wipe(); const s = 'One ray in. Everything out.'; if (stage.t - this.t0 > 1.4) text((cols - s.length) >> 1, rows - 3, s, HOT); if (stage.t - this.t0 > 3.5) text((cols - 14) >> 1, rows - 2, 'press any key', DIM); }, key() { quit(); return true; }, tap() { quit(); } }) },
    draw: { f: () => run(drawing()) }, life: { f: () => run(life()) }, snake: { f: () => run(snake()) }, rain: { f: () => run(rain()) },
    color: { f: (a) => { const c = (a || '').trim().toLowerCase(); if (!PHOSPHOR[c]) return tell('color green, color amber or color white'); T.to = PHOSPHOR[c]; T.tear = .3; S.beep(520, .06); tell(c === 'pink' ? 'Nobody ever made this one. They should have.' : `The tube is ${c} now.`); } },
    degauss: { f: () => { degauss(); tell('Magnets shaken.'); } },
    clear: { f: () => { sh.log = []; sh.wait = []; T.pic = null; } },
    whoami: { f: () => { tell(`Someone with a ${innerWidth} by ${innerHeight} window and good taste in rooms. That is all this one knows. `); say([seg('Room 28 noticed more: ', DIM), seg('open betray', HOT, 'open betray')]); } },
    off: { f: () => { T.off = 0; S.off(); } },
    reboot: { secret: 1, f: () => { T.off = 0; S.off(); stage.after(1.1, () => boot()); } },
    history: { secret: 1, f: () => sh.hist.forEach((l, i) => say([seg(String(i + 1).padStart(4) + '  ', DIM), seg(l, MAIN, l)])) },
    echo: { secret: 1, f: (a) => tell(a || 'echo') },
    date: { secret: 1, f: () => tell(new Date().toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) + '. The clock on this case stopped long ago.') },
    man: { secret: 1, f: (a) => (/^ray$/i.test(a || '') ? tell('Man Ray, artist, 1890 to 1976. He laid things on photo paper, switched on a lamp and called the pictures rayographs. One of ours.') : CMD[a]?.say || CMD[a] ? tell(`${a}: type it and see. That was always the real manual.`) : tell('What manual page do you want? Try: man ray'))},
    sudo: { secret: 1, f: () => tell('You are already in charge here.') }, rm: { secret: 1, f: (a) => { if (/-r?f|-fr/.test(a || '')) { T.off = 0; S.off(); stage.after(1.5, () => { T.off = -1; T.on = 0; S.on(); tell('Did you think I would let you?'); }); } else tell('Nothing here to delete. It is all made of light.'); } },
    vim: { secret: 1, f: () => tell('You would never get out. Try edit.') }, emacs: { secret: 1, f: () => tell('A fine operating system. This one has an editor too: edit.') }, nano: { secret: 1, f: () => CMD.edit.f() },
    exit: { secret: 1, f: () => tell('There is no exit, only a next room. Bottom right.') }, hello: { secret: 1, f: () => tell('Hello. Warm in here, isn\'t it? That is the tube.') }, claude: { secret: 1, f: () => tell('That is me. Ray asked for a room about coding, so I wrote a computer and put it in here.') },
    coffee: { secret: 1, f: () => { say('', '      ( (', '       ) )', '    ........', '    |      |]', '    \\      /', '     `----\'', ''); tell('Error 418. This is a teapot pretending.'); } },
    make: { secret: 1, f: (a) => tell(/sandwich/.test(a || '') ? 'No.' : 'Nothing to make. Try edit.') }, pwd: { secret: 1, f: () => tell('/ray/32/rooms/13') }, cd: { secret: 1, f: (a) => (a ? CMD.open.f(a) : tell('You are home.')) }, cat: { secret: 1, f: () => { sh.cat = 1.5; stage.after(2, () => say([seg('There was a cat on the keyboard. She lives here: ', MAIN), seg('open stray', HOT, 'open stray')])); } }, ping: { secret: 1, f: () => tell('pong') }, xyzzy: { secret: 1, f: () => { T.to = PHOSPHOR.pink; degauss(); tell('Something moves in the tube.'); } }, sl: { secret: 1, f: () => run(train()) }, uptime: { secret: 1, f: () => tell(`This screen has been on for ${Math.max(1, Math.round(stage.t / 60))} min.`) }, fortune: { secret: 1, f: () => tell(['A bug will find you before you find it.', 'The best time to save was a minute ago.', 'You will soon meet a semicolon.', 'It works on this machine.'][Math.floor(Math.random() * 4)]) },
  };
  for (const [a, b] of [['colour', 'color'], ['quit', 'exit'], ['hi', 'hello'], ['dir', 'ls'], ['cls', 'clear'], ['matrix', 'rain'], ['code', 'edit'], ['shader', 'edit'], ['paint', 'draw'], ['umbrella', 'rain'], ['neofetch', 'whoami'], ['shutdown', 'off'], ['logo', 'ray'], ['tea', 'coffee'], ['meow', 'cat']]) CMD[a] = { ...CMD[b], secret: 1 };

  /* anything else: a sum, or a picture made from a formula in x, y, r, a and t */
  const formula = (s) => {
    if (!/[+\-*/%(]|\bt\b/.test(s) || !/^[\w\s.,+\-*/%()<>?:=!&|]+$/.test(s)) return false;
    if (/^[\d\s.+\-*/%()]+$/.test(s)) { try { const v = Function('"use strict";return(' + s + ')')(); if (typeof v === 'number') { tell(String(+v.toFixed(10)), HOT); return true; } } catch { /* not a sum */ } }
    const g = s.replace(/(^|[^\w.])(\d+)(?![\w.])/g, '$1$2.');
    for (const wrapIt of [(e) => `float s_ = clamp(.5 + .5 * float(${e}), 0., 1.); color = vec3(smoothstep(.04, .72, s_), pow(s_, 2.6), .55 * sin(3.1416 * min(s_ * 1.2, 1.)) + pow(s_, 9.));`, (e) => `color = vec3(${e});`, (e) => `color = vec3(${e}, .5);`]) { const r = compile(`void main(){ float x = uv.x, y = uv.y, r = length(uv), a = atan(uv.y, uv.x); vec2 p = uv; ${wrapIt(g)} }`); if (!r.error) { shader(r.prog); T.pic = 'user'; T.panel = [0, 1, 0, 0]; T.mid = [.5, .5]; T.soft = .8; sh.log = []; sh.wait = []; say([seg('> ', DIM), seg(s, HOT)], [seg('Running it. ', DIM), seg('clear', HOT, 'clear'), seg(' takes it away.', DIM)]); return true; } }
    return false;
  };
  const enter = (s) => {
    s = s.replace(/\s+$/, ''); say([seg('> ', DIM), seg(s, HOT)]); sh.line = ''; sh.caret = 0; sh.h = 0; const q = s.trim(); if (!q) return; if (sh.hist[sh.hist.length - 1] !== q) sh.hist.push(q);
    const [, c, , a] = /^(\S+)(\s+(.*))?$/.exec(q), k = c.toLowerCase();
    if (Object.hasOwn(CMD, k)) CMD[k].f(a); else if (formula(q)) { /* it ran */ } else if (find(q)) go(find(q)); else { const near = names().find((n) => [...n].filter((ch, i) => q[i] === ch).length >= n.length - 1 && Math.abs(n.length - q.length) < 2); if (near) say([seg(`No ${c.slice(0, 20)} here. Did you mean `), seg(near, HOT, near), seg('?')]); else tell(`This machine does not know ${c.slice(0, 24)}. It does know help.`); }
  };
  const complete = () => { const v = sh.line; if (!v.trim()) return false; const [c, ...r] = v.split(/\s+/); let list = [], base = ''; if (/^(open|cd)$/i.test(c) && v.includes(' ')) { base = c + ' '; list = ROOMS.map((x) => x.id).filter((n) => n.startsWith(r.join(' ').toLowerCase())); } else if (/^colou?r$/i.test(c) && v.includes(' ')) { base = c + ' '; list = ['green', 'amber', 'white'].filter((n) => n.startsWith(r.join(' '))); } else list = names().filter((n) => n.startsWith(c.toLowerCase())); if (list.length === 1) { ta.value = sh.line = base + list[0] + (list[0] === 'open' || list[0] === 'color' ? ' ' : ''); sh.caret = sh.line.length; ta.setSelectionRange(sh.caret, sh.caret); } else if (list.length > 1) say([seg('  ' + list.slice(0, 12).join('  '), DIM)]); else S.beep(220, .05); return true; };

  /* print the shell into the grid */
  const links = []; const drawShell = () => {
    const bg = T.pic === 'user' ? 215 : 0; wipe(0); links.length = 0; const max = rows - 2, L = sh.log.slice(-max); let y = 1;
    for (const l of L) { let x = 1; for (const g of l) { const x0 = x; for (const ch of g.s) { if (x < cols - 1) put(x, y, ch, g.c, ch === ' ' ? 0 : bg); x++; } if (g.go) links.push([x0, y, x - 1, g.go]); } y++; }
    if (sh.wait.length || sh.leave) return; let x = text(1, y, '> ', DIM, bg); const room = cols - 5, from = Math.max(0, sh.caret - room); x = text(x, y, sh.line.slice(from, from + room + 1), HOT, bg); if (blink % 1 < .6) { const cx = 3 + sh.caret - from; put(cx, y, sh.line[sh.caret] || ' ', MAIN, 255, 1); }
  };

  /* ---------------------------------------------------------------- live shaders */
  let user = null, num = 0; const shader = (p) => { if (user && user !== p) gl.deleteProgram(user.p); user = p; };
  /* how many lines stand above the visitor's own: counted in the shader as the card gets it */
  const skip = final(gl, HEAD + PRE + '@' + POST, true).split('\n').findIndex((l) => l.includes('@'));
  const compile = (src) => {
    const body = /\bmainImage\b/.test(src) ? src + '\nvoid main(){ vec4 c; mainImage(c, gl_FragCoord.xy); color = c.rgb; }' : src;
    if (/\bwhile\s*\(\s*(true|1)|for\s*\([^;]*;\s*;/.test(src)) return { error: { line: src.slice(0, src.search(/\bwhile\s*\(\s*(true|1)|for\s*\([^;]*;\s*;/)).split('\n').length, msg: 'a loop that never ends' } };
    try { return { prog: new Program(gl, PRE + body + POST) }; } catch (e) { const m = /ERROR: \d+:(\d+): (.*)/.exec(e.message); let msg = (m?.[2] || 'does not link').replace(/^'([^']*)' : /, (_, a) => (a ? a + ': ' : '')).replace(/syntax error.*/, 'syntax error').replace(/undeclared identifier/, 'unknown name').slice(0, 60); return { error: { line: m ? Math.max(1, +m[1] - skip) : 1, msg } }; }
  };
  const store = {}; // edited versions, while the page is open
  /* on a narrow tube the code needs more of the line, so the picture beside it shrinks */
  const tight = () => Math.max(1, 41 / cols / .66);
  const editor = (which) => {
    let pick = Math.max(0, EXAMPLES.findIndex((e) => e.name === (which || '').trim())), src = '', top = 0, err = null, stale = 0, want = null, hot = null, scrub = null, side = 0;
    const TOP = 2, words = /\b(void|float|int|vec[234]|mat[234]|bool|for|if|else|return|const|in|out|inout|uniform|struct|while|do|break|continue|true|false)\b/, mine = /^(uv|color|t|mouse|res|hue|rot|rnd|noise|main)$/;
    const base = () => (V.tall ? Math.floor(rows * .42) : TOP), view = () => rows - base() - 2;
    const load = (i) => { pick = i; src = store[EXAMPLES[i].name] ?? EXAMPLES[i].src; top = 0; if (!pilot) { ta.value = src; const at = src.indexOf('\n') + 1; ta.setSelectionRange(at, at); } apply(); };
    const apply = () => { stale = 0; want = null; const r = compile(src); err = r.error || null; if (r.prog) shader(r.prog); self.err = err; };
    const numberAt = (i) => { const re = /(^|[^\w.])(\d+\.?\d*|\.\d+)(?!\w)/g; let m; while ((m = re.exec(src))) { const at = m.index + m[1].length; if (i >= at && i <= at + m[2].length) return { i: at, s: m[2] }; } return null; };
    const lineStart = (n) => { let i = 0; while (n-- > 0) { const k = src.indexOf('\n', i); if (k < 0) return src.length; i = k + 1; } return i; };
    const indexAt = (cx, cy, tight) => { const ln = cy - base() + top, all = src.split('\n'); if (ln < 0 || cy < base() || cy > rows - 2) return -1; if (ln >= all.length) return tight ? -1 : src.length; const c = cx - 4 + side; if (tight && (c < 0 || c > all[ln].length)) return -1; return lineStart(ln) + clamp(c, 0, all[ln].length); };
    /* while a number is dragged it becomes a uniform, so the picture follows without compiling again */
    const grab = (n) => { const whole = !n.s.includes('.'), dec = whole ? 0 : n.s.length - n.s.indexOf('.') - 1, v = parseFloat(n.s); scrub = { ...n, v, from: v, dec, whole, live: false, before: src.slice(0, n.i), after: src.slice(n.i + n.s.length) }; const r = compile(scrub.before + (whole ? 'uInt' : 'uNum') + scrub.after); if (r.prog) { shader(r.prog); scrub.live = true; err = null; } num = v; };
    const slide = (dx) => { if (!scrub) return; const s = scrub, step = s.whole || s.dec === 0 ? 1 / 16 : .1 ** s.dec / (s.dec > 1 ? 1.2 : 5); let v = s.from + dx * step; const f = 10 ** s.dec; v = s.whole || s.dec === 0 ? Math.round(v) : Math.round(v * f) / f; if (v < 0) v = 0; if (v === s.v) return; s.v = v; num = v; const t = s.whole ? String(v) : s.dec === 0 ? v + '.' : v.toFixed(s.dec); src = s.before + t + s.after; s.s = t; hot = { i: s.i, s: t }; if (!s.live) { stale = .05; want = src; } dirty = true; };
    const drop = () => { if (!scrub) return; store[EXAMPLES[pick].name] = src; if (!pilot) { ta.value = src; ta.setSelectionRange(scrub.i, scrub.i + scrub.s.length); } scrub = null; };
    const tabs = []; let from = null;
    const self = {
      name: 'edit', get src() { return src; }, load, numberAt, grab, slide, drop, indexAt, find: (s, nth = 0) => { let i = -1; for (let k = 0; k <= nth; k++) i = src.indexOf(s, i + 1); return i; }, set hot(v) { hot = v; },
      begin() { mode(...V.code); T.pic = 'user'; self.resize(); load(pick); hint(matchMedia('(hover: hover)').matches ? 'Drag a number sideways, or click and type.' : 'Drag a number sideways, or tap and type.'); S.beep(990, .04); },
      resize() { mode(...V.code); T.panel = V.tall ? [.42 + .02, .13, 1, 1] : [clamp(41 / cols, .5, .66), .11, 0, 1]; if (V.tall) T.panel[0] = 1 - .43; T.mid = V.tall ? [.5, .79] : [(1 + T.panel[0]) / 2 - .01 + (tight() - 1) * .12, .5]; T.soft = 1; },
      input() { if (ta.value === src) return; src = ta.value.replace(/\t/g, '  '); store[EXAMPLES[pick].name] = src; stale = .22; want = src; hot = null; dirty = true; },
      frame(dt) {
        if (want && (stale -= dt) <= 0) { const was = !!err; apply(); if (err && !was) S.beep(180, .08); }
        const all = src.split('\n'), caret = pilot ? -1 : ta.selectionStart, end = pilot ? -1 : ta.selectionEnd, b = base(); let at = 0;
        if (caret >= 0 && !hot && document.activeElement === ta) { const ln = src.slice(0, caret).split('\n').length - 1, col = caret - lineStart(ln); if (ln < top) top = ln; if (ln >= top + view()) top = ln - view() + 1; side = Math.max(0, col - (cols - 8)); } else side = 0; top = clamp(top, 0, Math.max(0, all.length - view()));
        wipe(0); tabs.length = 0; let x = 1; const ty = V.tall ? b - 1 : 0; EXAMPLES.forEach((e, i) => { tabs.push([x, ty, x + e.name.length + 1, i]); x = text(x, ty, ' ' + e.name + ' ', i === pick ? MAIN : DIM, i === pick ? 255 : 160, i === pick); if (!V.tall && cols > 41) x++; }); if (!V.tall && cols > 41) { tabs.push([cols - 8, 0, cols - 2, 'x']); text(cols - 7, 0, 'close', MAIN, 200); } else { tabs.push([cols - 4, ty, cols - 1, 'x']); text(cols - 3, ty, 'x', MAIN, 200); }
        for (let i = 0; i < all.length; i++) {
          const s = all[i], y = b + i - top; if (y >= b && y < rows - 1) {
            const bad = err && err.line === i + 1; text(0, y, String(i + 1).padStart(2) + ' ', bad ? RED : FAINT, 0); let k = 0;
            const re = /(\/\/.*$)|((?:\d+\.?\d*|\.\d+)(?!\w))|([A-Za-z_]\w*)|(\s+)|(.)/g; let m;
            while ((m = re.exec(s))) { const c = m[1] ? DIM : m[2] ? GOLD : m[3] ? (words.test(m[3]) ? SKY : mine.test(m[3]) ? HOT : MAIN) : MAIN; for (const ch of m[0]) { const idx = at + k, sel = idx >= caret && idx < end, h = hot && idx >= hot.i && idx < hot.i + hot.s.length; put(4 + k - side, y, ch, h ? GOLD : c, sel || h ? 255 : ch === ' ' ? 0 : 160, sel || h); k++; } }
            if (caret === end && caret >= at && caret <= at + s.length && blink % 1 < .6 && document.activeElement === ta && !hot) put(4 + caret - at - side, y, s[caret - at] || ' ', MAIN, 255, 1);
            if (bad) { const msg = ' ' + err.msg + ' ', x0 = Math.min(5 + s.length, Math.max(4, cols - msg.length - 1)); text(x0, y, msg.slice(0, cols - 5), RED, 255, 1); }
          } at += s.length + 1;
        }
        const st = err ? `line ${err.line}: ${err.msg}` : 'running'; text(1, rows - 1, st.slice(0, cols - 2), err ? RED : DIM, 130); if (hot && !V.tall) text(cols - 22, rows - 1, '↔ drag to change', GOLD, 200);
      },
      hover(c) { if (scrub) return; hot = null; const t = c && tabs.find((q) => c[1] === q[1] && c[0] >= q[0] && c[0] <= q[2]); if (t) { cv.style.cursor = 'pointer'; return; } const i = c ? indexAt(c[0], c[1], true) : -1; hot = i >= 0 ? numberAt(i) : null; cv.style.cursor = hot ? 'ew-resize' : 'text'; },
      press(c) { if (!c) return; const t = tabs.find((q) => c[1] === q[1] && c[0] >= q[0] - 1 && c[0] <= q[2] + 1); if (t) { S.key(); if (t[3] === 'x') quit(); else { load(t[3]); T.tear = .35; } return; } const i = indexAt(c[0], c[1], true), n = i >= 0 ? numberAt(i) : null; if (n) { from = P.x; hot = n; grab(n); S.key(); return; } const j = indexAt(c[0], c[1], false); if (j >= 0) { ta.setSelectionRange(j, j); from = null; self.sel = j; } },
      drag(c) { if (scrub) { slide(P.x - from); return; } if (self.sel !== undefined && c) { const j = indexAt(c[0], c[1], false); if (j >= 0) ta.setSelectionRange(Math.min(j, self.sel), Math.max(j, self.sel)); } },
      release() { drop(); self.sel = undefined; hot = null; },
      wheel(d) { top += Math.sign(d) * 2; },
      key(e) { if (e.key === 'Escape') { quit(); return true; } if (/^F[1-4]$/.test(e.key)) { load(+e.key[1] - 1); return true; } if (e.key === 'Tab' && !e.shiftKey) { ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); self.input(); return true; } if (e.key === 'Enter') { const a = ta.selectionStart, l = src.slice(src.lastIndexOf('\n', a - 1) + 1, a), pad = /^\s*/.exec(l)[0] + (/\{\s*$/.test(l) ? '  ' : ''); ta.setRangeText('\n' + pad, a, ta.selectionEnd, 'end'); self.input(); return true; } return false; },
      end() { shader(null); },
    };
    return self;
  };

  /* ---------------------------------------------------------------- small programs */
  const letters = (w, h) => { /* RAY as a bitmap w x h */ const c = document.createElement('canvas'), W = wordPaths('RAY'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.scale(w / W.width, h / 100); for (const g of W.items) { x.save(); x.translate(g.x, 0); x.fill(g.path); x.restore(); } const d = x.getImageData(0, 0, w, h).data; return (i, j) => d[(j * w + i) * 4 + 3] > 120; };
  const footer = (s) => { text(0, rows - 1, ' '.repeat(cols), DIM); text(1, rows - 1, s.slice(0, cols - 2), DIM); };
  const life = () => {
    let W, H, a, b, age, acc = -1.1, gen = 0, calmed = 0; const seed = () => { W = cols; H = (rows - 1) * 2; a = new Uint8Array(W * H); b = new Uint8Array(W * H); age = new Uint8Array(W * H); const w = Math.min(W - 6, 58), h = Math.round(w / 2.41), m = letters(w, h), ox = (W - w) >> 1, oy = (H - h) >> 1; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (m(i, j)) a[(j + oy) * W + i + ox] = 1; gen = 0; };
    const add = (c, u) => { const x = Math.floor(u[0] * W), y = Math.floor(u[1] * rows * 2); for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (Math.random() < .62) { const X = mod(x + i, W), Y = y + j; if (Y >= 0 && Y < H) a[Y * W + X] = 1; } };
    return { name: 'life', begin() { seed(); hint('Draw some life with the pointer.'); }, resize() { mode(...V.shell); seed(); },
      frame(dt) { acc += dt * (calm() ? 4 : 13); while (acc > 1) { acc--; gen++; let ch = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const l = x ? x - 1 : W - 1, r = x < W - 1 ? x + 1 : 0, u = (y ? y - 1 : H - 1) * W, d = (y < H - 1 ? y + 1 : 0) * W, o = y * W, n = a[u + l] + a[u + x] + a[u + r] + a[o + l] + a[o + r] + a[d + l] + a[d + x] + a[d + r], v = n === 3 || (n === 2 && a[o + x]) ? 1 : 0; b[o + x] = v; if (v !== a[o + x]) ch++; age[o + x] = v ? Math.min(255, age[o + x] + 1) : 0; } [a, b] = [b, a]; calmed = ch < 26 ? calmed + 1 : 0; if (calmed > 60 || gen > 900) { seed(); acc = -1; calmed = 0; } }
        for (let y = 0; y < rows - 1; y++) for (let x = 0; x < cols; x++) { const p = a[y * 2 * W + x], q = a[(y * 2 + 1) * W + x], g = Math.min(p ? age[y * 2 * W + x] : 255, q ? age[(y * 2 + 1) * W + x] : 255); put(x, y, p && q ? '█' : p ? '▀' : q ? '▄' : ' ', g < 3 ? HOT : g < 24 ? MAIN : g < 90 ? SKY : DIM); } footer(`generation ${gen}   ${small() ? 'x: leave' : 'draw with the pointer, r: again, esc: leave'}`); },
      press(c) { if (c && c[1] >= rows - 1) quit(); else if (c) add(c, c[2]); }, drag(c) { c && add(c, c[2]); }, key(e) { if (e.key === 'r') { seed(); acc = -1; return true; } if (/Escape|^[qx]$/.test(e.key)) { quit(); return true; } return e.key.length === 1; } };
  };
  const snake = () => {
    let W, H, body, dir, next, food, k, score, dead, acc = 0, grow, best = 0, tap; const S3 = 'RAY';
    const place = () => { do food = [1 + Math.floor(Math.random() * (W - 2)), 1 + Math.floor(Math.random() * (H - 2))]; while (body.some((b) => b[0] === food[0] && b[1] === food[1])); };
    const reset = () => { W = cols >> 1; H = rows - 1; const y = H >> 1; body = [[7, y], [6, y], [5, y], [4, y]]; dir = [1, 0]; next = []; score = k = grow = 0; dead = 0; place(); };
    const turn = (d) => { const l = next[next.length - 1] || dir; if (l[0] !== -d[0] || l[1] !== -d[1]) if (l[0] !== d[0] || l[1] !== d[1]) next.push(d); };
    const brain = () => { const h = body[0], ok = (d) => { const x = h[0] + d[0], y = h[1] + d[1]; return x >= 0 && y >= 0 && x < W && y < H && !body.slice(0, -1).some((b) => b[0] === x && b[1] === y); }, c = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter((d) => (d[0] !== -dir[0] || d[1] !== -dir[1]) && ok(d)).sort((p, q) => Math.abs(h[0] + p[0] - food[0]) + Math.abs(h[1] + p[1] - food[1]) - Math.abs(h[0] + q[0] - food[0]) - Math.abs(h[1] + q[1] - food[1])); if (c[0]) next = [c[0]]; };
    return { name: 'snake', begin() { reset(); hint(P.type === 'touch' ? 'Swipe to turn.' : 'Arrow keys to turn.'); }, resize() { mode(...V.shell); reset(); },
      frame(dt) { if (dead) { dead += dt; } else { acc += dt * Math.min(17, 8 + score * .28); while (acc > 1 && !dead) { acc--; if (pilot) brain(); if (next.length) dir = next.shift(); const h = [body[0][0] + dir[0], body[0][1] + dir[1]]; if (h[0] < 0 || h[1] < 0 || h[0] >= W || h[1] >= H || body.some((b) => b[0] === h[0] && b[1] === h[1])) { dead = .01; best = Math.max(best, score); T.tear = .7; S.beep(140, .3); break; } body.unshift(h); if (h[0] === food[0] && h[1] === food[1]) { score += k === 2 ? 3 : 1; grow += 2; S.beep([660, 830, 990][k], .07); if (k === 2) T.deg = Math.max(T.deg, .25); k = (k + 1) % 3; place(); } if (grow) grow--; else body.pop(); } }
        wipe(); for (let y = 0; y < H; y++) for (let x = (y % 2); x < W; x += 2) put(x * 2, y, '·', FAINT); body.forEach((b, i) => { const c = SPEC + Math.round((i / Math.max(body.length - 1, 12)) * 31); const ch = dead && Math.floor(dead * 8) % 2 ? '▒' : '█'; put(b[0] * 2, b[1], ch, i ? c : HOT); put(b[0] * 2 + 1, b[1], ch, i ? c : HOT); }); if (blink % .5 < .4) { put(food[0] * 2, food[1], S3[k], HOT, 0, 1); put(food[0] * 2 + 1, food[1], ' ', HOT, 0, 1); }
        footer(`score ${score}   best ${best}   ${small() ? 'x: leave' : 'arrows, esc: leave'}`); if (dead > .5) { const m = ' ' + (score > 11 ? 'That was a good snake.' : 'Ouch.') + (small() ? ' Tap. ' : ' Space to go again. '); text((cols - m.length) >> 1, H >> 1, m, MAIN, 0, 1); if (pilot && dead > 1.6) reset(); } },
      press(c) { if (c && c[1] >= rows - 1) return quit(); tap = [P.x, P.y]; if (dead > .5) reset(); }, drag() { if (!tap) return; const dx = P.x - tap[0], dy = P.y - tap[1]; if (Math.max(Math.abs(dx), Math.abs(dy)) > 22) { turn(Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]); tap = [P.x, P.y]; } },
      key(e) { const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] }[e.key]; if (d) { turn(d); return true; } if (e.key === 'Escape' || e.key === 'q') { quit(); return true; } if (e.key === ' ' || e.key === 'Enter') { if (dead > .3) reset(); return true; } return e.key.length === 1; } };
  };
  const rain = () => {
    let drops, ux = .5, uy = .55; const r = rng(4), reset = () => { drops = Array.from({ length: Math.round(cols * 1.5) }, () => ({ x: r.int(0, cols - 1), y: r.range(-rows, rows), v: r.range(9, 26), n: r.int(2, 6) })); }, half = () => (small() ? 6 : 8);
    return { name: 'rain', begin() { reset(); hint('Move the umbrella.'); T.slow = 1; }, resize() { mode(...V.shell); reset(); }, end() { T.slow = 0; },
      frame(dt, t) { const u = !P.auto && P.user && !pilot ? onTube(P.x, P.y) : [.5 + Math.sin(t * .7) * .26, .56 + Math.sin(t * 1.1) * .05]; if (u) { ux = damp(ux, clamp(u[0], .1, .9), 9, dt); uy = damp(uy, clamp(u[1], .2, .82), 9, dt); } wipe(); const w = half(), cx = Math.round(ux * cols), cy = Math.round(uy * rows), roof = (x) => { const d = (x - cx) / w; return Math.abs(d) > 1 ? 1e9 : cy - Math.round(Math.sqrt(1 - d * d) * 4); };
        const wind = Math.sin(t * .5) * 2; for (const d of drops) { d.y += d.v * dt * (calm() ? .3 : 1); d.x += wind * dt * .6; const x = Math.floor(mod(d.x, cols)), top = roof(x); if (d.y > Math.min(rows - 1, top - 1) || d.dry) { if (d.y < top + 2 && top < rows) { put(x, top - 1, r() < .5 ? '\'' : '`', HOT); if (r() < .4) put(x + (r() < .5 ? 1 : -1), top - 2, '.', MAIN); } else if (d.y >= rows - 1) put(x, rows - 1, r() < .5 ? '-' : '~', HOT); if (d.y > top || d.y >= rows - 1) { d.y = r.range(-8, 0); d.x = r.int(0, cols - 1); d.v = r.range(9, 26); } } for (let k = 0; k < d.n; k++) { const y = Math.floor(d.y) - k; if (y < top) put(x, y, k ? '│' : 'RAY'[(x + y) % 3 < 0 ? 0 : (x + y) % 3], k === 0 ? HOT : k === 1 ? MAIN : DIM); } }
        for (let x = cx - w; x <= cx + w; x++) { const y = roof(x), c = SPEC + Math.round(((x - cx + w) / (2 * w)) * 31), low = cy; for (let j = y; j <= low; j++) put(x, j, j === y ? '▄' : '█', c); const s = (x - cx + w) % 4; if (s === 0 && x > cx - w && x < cx + w) for (let j = y + 1; j <= low; j++) put(x, j, '▓', c); } for (let j = 1; j < 6; j++) put(cx, cy + j, '│', HOT); put(cx, cy + 6, '└', HOT); put(cx + 1, cy + 6, '┘', HOT); },
      key(e) { quit(); return e.key.length === 1 || e.key === 'Escape'; } };
  };
  const drawing = () => {
    const ramp = '░▒▓█'; let art, brush = null, ink = 0, pw = 0; const inks = [MAIN, HOT, RED, GOLD, SPEC + 12, SKY, SPEC + 24, PINK]; const reset = () => { art = new Map(); };
    const dab = (x, y, k = 1) => { if (y >= rows - 2 || y < 0 || x < 0 || x >= cols) return; const key = y * 256 + x, was = art.get(key); art.set(key, brush ? [brush, inks[ink]] : [ramp[Math.min(3, (was && was[1] === inks[ink] && ramp.includes(was[0]) ? ramp.indexOf(was[0]) : -1) + k)], inks[ink]]); };
    const line = (a, b) => { const n = Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), 1); for (let i = 1; i <= n; i++) { const x = Math.round(a[0] + (b[0] - a[0]) * i / n), y = Math.round(a[1] + (b[1] - a[1]) * i / n); dab(x, y, 3); dab(x + 1, y, 3); dab(x - 1, y); dab(x + 2, y); if (i % 2) { dab(x, y - 1); dab(x + 1, y + 1); } } }; let last = null;
    return { name: 'draw', begin() { reset(); hint('Paint on the glass. Any letter key becomes the brush.'); }, resize() { mode(...V.shell); }, line, ink: (i) => { ink = i; },
      frame() { wipe(); for (const [k, [ch, c]] of art) put(k & 255, k >> 8, ch, c); pw = Math.max(2, Math.min(4, Math.floor((cols - 14) / inks.length))); inks.forEach((c, i) => { for (let x = 0; x < pw; x++) { put(1 + i * pw + x, rows - 1, '█', c); if (i === ink) put(1 + i * pw + x, rows - 2, '▄', HOT); } }); const x = 2 + inks.length * pw; text(x, rows - 1, 'wipe', MAIN); text(x + 6, rows - 1, small() ? 'x' : 'close', MAIN); if (!art.size && !pilot) text((cols - 22) >> 1, rows >> 1, 'Go on, draw something', DIM); if (brush) put(cols - 2, rows - 1, brush, HOT); },
      press(c) { if (!c) return; if (c[1] >= rows - 2) { const i = Math.floor((c[0] - 1) / pw), x = 2 + inks.length * pw; if (i >= 0 && i < inks.length) ink = i; else if (c[0] >= x && c[0] < x + 5) reset(); else if (c[0] >= x + 5) quit(); S.key(); last = null; return; } last = c; line(c, c); }, drag(c) { if (!c) { last = null; return; } if (last) line(last, c); last = c; }, release() { last = null; },
      hover(c) { cv.style.cursor = 'crosshair'; }, key(e) { if (e.key === 'Escape') { quit(); return true; } if (e.key === 'Backspace' || e.key === 'Delete') { reset(); brush = null; return true; } if (/^[1-8]$/.test(e.key)) { ink = +e.key - 1; return true; } if (e.key.length === 1) { brush = e.key === ' ' ? null : e.key; return true; } return false; } };
  };
  const train = () => { let x = null; const art = ['      ____            ', '  ___|  __|___   ____ ', ' |  RAY  ____ |_|_[]_|', '=|______|[][]|__|____|', '  (O)==(O)==(O)  o  o ']; return { name: 'sl', begin() { x = cols; }, frame(dt) { x -= dt * 17; wipe(); const y0 = (rows >> 1) - 1; for (let i = 0; i < 9; i++) { const s = noise(i * 3.1, stage.t * 1.5) * 1.5; put(Math.round(x + 7 + i * 3 + s), Math.round(y0 - 1 - i * .7), 'oO0@●·'[i % 6], i < 3 ? HOT : i < 6 ? MAIN : DIM); } for (let c = 0; c < 3; c++) art.forEach((l, j) => [...(c ? ['', '  __________________  ', ' |  |  |  |  |  |  | |', '_|__|__|__|__|__|__|_|', '  (o)(o)      (o)(o)  '][j] : l)].forEach((ch, i) => { if (ch !== ' ') put(Math.round(x + c * 22 + i), y0 + j, ch, c ? SPEC + 8 + c * 9 : MAIN); })); text(0, y0 + 5, '─'.repeat(cols), DIM); if (x < -70) { quit(); tell('You meant ls. Everyone does.'); } }, key() { return true; } }; };

  /* ---------------------------------------------------------------- it runs by itself until you touch it */
  let pilot = null, wake = 0, idle = 0;
  const typeIt = function* (s, v = .075) { for (const ch of s) { sh.line += ch; sh.caret = sh.line.length; dirty = true; S.key(); yield v * (.6 + Math.random() * .8); } };
  const cmd = function* (s, v) { yield* typeIt(s, v); yield .22; S.enter(); enter(sh.line); };
  const drag = function* (ed, find, nth, path, off = 0) { const i = ed.find(find, nth); if (i < 0) return; const n = ed.numberAt(i + off); if (!n) return; ed.hot = n; yield .28; ed.grab(n); let x = 0; for (const [to, secs] of path) { const a = x, k = Math.max(1, Math.round(secs * 60)); for (let j = 1; j <= k; j++) { const q = j / k, e = q * q * (3 - 2 * q); x = a + (to - a) * e; ed.slide(x); yield 1 / 60; } yield .12; } ed.drop(); ed.hot = null; };
  const show = function* () {
    for (let round = 0; ; round++) {
      if (round === 0) yield .55; yield* cmd('edit', .06); yield .5;
      yield* drag(prog, 'petals = ', 0, [[-64, .5], [80, 1]], 9); yield .3; if (round) { yield* drag(prog, '0.08 * w', 0, [[14, .8]]); yield .5; }
      prog.load(2); T.tear = .35; S.key(); yield .7; yield* drag(prog, '0.9)', 0, [[-24, 1.3], [30, .9]]); yield .6; degauss(); yield 1.6; prog.load(1); T.tear = .3; yield .6; yield* drag(prog, '1.6', 0, [[60, 1.6]]); yield 1.4; prog.load(3); T.tear = .3; yield .7; yield* drag(prog, '3.2', 0, [[60, 1.2], [-20, 1]]); yield 1.2; quit(); yield .5;
      yield* cmd('ls'); yield 2.8; yield* cmd('life'); yield 5.5; quit(); yield .4; yield* cmd('color amber'); yield 1.2; yield* cmd('sin(x*8+t)*cos(y*6)', .05); yield 3; yield* cmd('clear'); yield .3; yield* cmd('rain'); yield 5.5; quit(); yield .4; yield* cmd('color green'); yield .7; yield* cmd('snake'); yield 7; quit(); yield .4; yield* cmd('degauss'); yield 1.4; yield* cmd('ray'); yield 4.2; quit(); yield* cmd('clear'); yield .5;
    }
  };
  const flyBy = () => { pilot = show(); wake = 0; };
  const takeOver = (keep) => { idle = 0; if (!pilot) return false; pilot = null; sh.line = ''; sh.caret = 0; ta.value = ''; if (prog && !keep) quit(); else if (prog?.name === 'edit') { prog.hot = null; prog.drop(); ta.value = prog.src; } sh.wait = []; if (!prog && T.pic) T.pic = null; dirty = true; return true; };
  const boot = () => { quit(); sh.log = []; sh.wait = []; T.off = -1; T.on = 0; T.pic = null; S.on(); say([seg('RAY 32', HOT), seg('  room 13, coding', MAIN)], [seg(small() ? '27 kV ok. 32 rooms ok.' : '27,000 volts ok. 32 rooms ok. Coffee cold.', DIM)], '', [seg('Type '), seg('help', HOT, 'help'), seg('. Or type anything.')], ''); };

  /* ---------------------------------------------------------------- keys, chips, pointer */
  const focus = () => { if (!clean && document.activeElement !== ta) ta.focus({ preventScroll: true }); };
  const revive = () => { if (T.off < 0) return false; if (T.off > .7) { T.off = -1; T.on = 0; S.on(); } return true; };
  const onKey = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return; if (e.target.closest?.('button,a,input') && (e.key === 'Enter' || e.key === ' ' || e.key === 'Tab')) return; if (reading()) return;
    if (/^(Shift|Control|Alt|Meta|CapsLock)$/.test(e.key)) return; const eat = () => { e.preventDefault(); e.stopPropagation(); };
    if (T.off >= 0) { if (e.key !== 'Tab') { revive(); eat(); } return; }
    if (e.target !== ta && e.key !== 'Tab') focus();
    const arrow = /^(Arrow|Enter|Home|End|Page)/.test(e.key), was = pilot; if (e.key !== 'Tab') { if (takeOver(arrow && prog?.name === 'edit')) { if (arrow || e.key === 'Escape') { eat(); return; } } }
    if (e.key.length === 1 || e.key === 'Backspace') S.key();
    if (prog) { if (prog.key?.(e)) eat(); return; }
    if (e.key === 'Enter') { eat(); S.enter(); const v = ta.value; ta.value = ''; enter(v); } else if (e.key === 'Tab' && !e.shiftKey) { if (complete()) eat(); } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { eat(); sh.h = clamp(sh.h + (e.key === 'ArrowUp' ? 1 : -1), 0, sh.hist.length); ta.value = sh.line = sh.h ? sh.hist[sh.hist.length - sh.h] : ''; sh.caret = sh.line.length; ta.setSelectionRange(sh.caret, sh.caret); dirty = true; } else if (e.key === 'Escape') { if (ta.value) { ta.value = sh.line = ''; sh.caret = 0; eat(); } else location.href = '../index.html#' + me.id; } blink = 0;
  };
  addEventListener('keydown', onKey, true);
  ta.addEventListener('input', () => { idle = 0; blink = 0; if (prog) { if (prog.input) prog.input(); else ta.value = ''; return; } if (ta.value.includes('\n')) { const v = ta.value.split('\n')[0]; ta.value = ''; enter(v); } else { sh.line = ta.value; sh.caret = ta.selectionStart; } dirty = true; });
  document.addEventListener('selectionchange', () => { if (!prog && !pilot && document.activeElement === ta) { sh.caret = ta.selectionStart; dirty = true; } });
  const chips = ['help', 'ls', 'edit', 'draw', 'life', 'snake', 'rain', 'degauss'].map((c) => el('button', { type: 'button', className: 'chip', onclick: () => { if (T.off >= 0) { revive(); return; } takeOver(false); if (prog) quit(); S.enter(); enter(c); if (matchMedia('(hover: hover)').matches) focus(); } }, c));
  const hard = { power: el('button', { type: 'button', 'aria-label': 'Power button', title: 'Power', onclick: () => { if (T.off >= 0) { revive(); return; } takeOver(); CMD.off.f(); } }), degauss: el('button', { type: 'button', 'aria-label': 'Degauss button', title: 'Degauss', onclick: () => { idle = 0; degauss(); } }), hold: el('button', { type: 'button', 'aria-label': 'Vertical hold', title: 'Vertical hold', onclick: () => { idle = 0; T.spin = calm() ? 0 : 1.6; S.key(); } }), color: el('button', { type: 'button', 'aria-label': 'Change the colour of the tube', title: 'Colour', onclick: () => { idle = 0; const k = ['green', 'amber', 'white'], i = k.findIndex((c) => PHOSPHOR[c] === T.to); T.to = PHOSPHOR[k[(i + 1) % 3]]; S.key(); } }) };
  ui.className = 'crt'; ui.append(el('div', { className: 'dock crt-dock' }, chips), el('div', { className: 'crt-hard' }, Object.values(hard)), ta, live);
  let held = 0, wasDown = false, start0 = null;
  const pointer = (dt) => {
    const c = cellAt(P.x, P.y); if (P.dx || P.dy) idle = 0;
    if (P.pressed && P.user) {
      idle = 0; held = 0; start0 = [P.x, P.y]; if (revive()) return; const inEd = prog?.name === 'edit'; const was = takeOver(inEd || !!prog); if (!c) return; wasDown = true;
      if (prog) prog.press?.(c); else { const l = links.find((q) => q[1] === c[1] && c[0] >= q[0] && c[0] <= q[2]); if (l && !was) { S.enter(); ta.value = ''; enter(l[3]); wasDown = false; } }
    }
    if (P.down && wasDown && !P.pressed) { held += dt; if (prog) prog.drag?.(c); }
    /* the pointer is a magnet: hold it on the glass */
    const u = onTube(P.x, P.y), pull = P.down && wasDown && u && (!prog || prog.name === 'ray') && held > .12 ? 1 : 0; if (pull && T.pull !== 1) sound.tone({ f: 80, to: 60, d: .3, g: .12 }); T.pull = pull; if (u) T.at = [u[0], 1 - u[1]];
    if (P.released && wasDown) { wasDown = false; if (prog) { if (held < .3 && Math.hypot(P.x - start0[0], P.y - start0[1]) < 8) prog.tap?.(c); prog?.release?.(); } }
    if (!P.down && P.user) { if (prog) prog.hover?.(c); else cv.style.cursor = c && links.some((q) => q[1] === c[1] && c[0] >= q[0] && c[0] <= q[2]) ? 'pointer' : 'text'; }
    if (P.wheel) prog?.wheel?.(P.wheel);
  };
  cv.addEventListener('pointerup', () => { if (prog?.name === 'snake' || prog?.name === 'draw' || prog?.name === 'life' || prog?.name === 'rain') return; if (held < .35 || matchMedia('(hover: hover)').matches) focus(); });
  cv.addEventListener('mousedown', (e) => e.preventDefault());
  /* keep the prompt above a phone's keyboard */
  visualViewport?.addEventListener('resize', () => { const gap = innerHeight - visualViewport.height, need = gap > 120 ? Math.max(0, V.cy + V.S * .98 - visualViewport.height + 6) : 0; stage.host.style.transform = need ? `translateY(${-Math.min(need, V.cy - V.S * .6)}px)` : ''; });

  let was = ''; const fitRoom = (force) => { const k = stage.w + 'x' + stage.h; if (k === was && !force) return; was = k; layoutRoom(); if (!prog) mode(...V.shell); dirty = true; };
  stage.onResize(() => fitRoom()); document.fonts?.ready.then(() => fitRoom(true)); await fetchPlate(V.tall ? 'tall' : 'wide');
  addEventListener('gone', () => { document.querySelector('.sorry').textContent = 'That shader was too much for the graphics card, so here is a film of the monitor. Reload the page to switch it back on.'; });
  boot(); if (!clean && matchMedia('(hover: hover) and (pointer: fine)').matches) focus(); /* a phone waits for a tap: whoever types on half a screen loses sight of the title and the way on */ flyBy(); window.__ready = true;

  /* ---------------------------------------------------------------- every frame */
  const px = [0, 0]; let bed = null, outAcc = 0;
  stage.run((dt, t) => {
    blink += dt; idle += dt; pointer(dt);
    if (!pilot && idle > 50 && !reading() && !Object.keys(store).length && T.off < 0) { if (prog) quit(); flyBy(); }
    if (pilot && T.pow[1] > .9) { wake -= dt; let guard = 0; while (pilot && wake <= 0 && guard++ < 40) { const r = pilot.next(); if (r.done) { pilot = null; break; } wake += r.value; } }
    if (sh.cat > 0) { sh.cat -= dt; if (Math.random() < .7) { sh.line += 'ggghhh7y6666;;;lk'[Math.floor(Math.random() * 17)]; sh.caret = sh.line.length; S.key(); } if (sh.cat <= 0) { sh.line = ta.value = ''; sh.caret = 0; } dirty = true; }
    outAcc = Math.min(outAcc + dt * 46, 6); while (outAcc > 1 && sh.wait.length) { outAcc--; sh.log.push(sh.wait.shift()); if (sh.log.length > 200) sh.log.shift(); dirty = true; if (sound.on && !prog) sound.noise({ f: 3200, q: 2, d: .012, g: .02 }); }

    /* power */
    if (T.off >= 0) { T.off += dt; const a = clamp(T.off / .13), b = clamp((T.off - .1) / .2); T.pow = [1 - b * .994 * b, 1 - a * .994]; T.glow = T.off < .32 ? 1 : Math.exp(-(T.off - .32) * 1.9); }
    else { T.on += dt; const a = clamp((T.on - .06) / .16), b = clamp((T.on - .2) / .3), e = 1 - (1 - b) ** 3; T.pow = [.006 + .994 * a * a * (3 - 2 * a), .006 + .994 * e + Math.sin(clamp((T.on - .4) / .35) * 3.14) * .035]; T.glow = clamp(T.on / .1) * (.55 + .45 * clamp((T.on - .3) / .5)) * (1 + .5 * Math.exp(-T.on * 5)); }
    T.deg = T.deg > .004 ? T.deg * Math.exp(-dt * 2.3) : 0; if (calm()) T.deg = Math.min(T.deg, .12); T.tear = T.tear > .01 ? T.tear * Math.exp(-dt * 9) : 0;
    if (T.spin > 0) { T.spin -= dt * .75; T.roll = T.roll + dt * Math.max(T.spin, .35); if (T.spin <= .35 && T.roll % 1 < dt) { T.spin = T.roll = 0; } else T.roll %= 1; }
    const k = 1 - Math.exp(-dt * 7); for (let i = 0; i < 3; i++) T.ink[i] += (T.to[i] - T.ink[i]) * k; repaint();

    /* the grid of characters */
    if (prog) prog.frame(dt, t); else if (dirty || true) { drawShell(); dirty = false; }
    cellTex.update(cells);
    /* the picture behind them */
    const isPic = !!T.pic; T.picA = damp(T.picA, isPic ? (T.soft ?? 1) : 0, isPic ? 14 : 9, dt); const asp = V.h[0] * .965 / .955;
    if (T.pic === 'logo') pass(gl, G.logo, { uRes: [picT.w, picT.h], uMid: T.mid, uAsp: asp, uAge: t - T.t0, uScale: Math.min(asp * .74, .95), uWord: wordTex }, picT);
    else if (T.pic === 'user' && user) { const m = onTube(P.x, P.y) || [.5, .5]; pass(gl, user, { uRes: [picT.w, picT.h], uMid: T.mid, uAsp: asp, uZoom: !prog ? 1 : V.tall ? 1.7 : T.panel[0] > .6 ? 1.3 * tight() : 1, t, mouse: [(m[0] - T.mid[0]) * 2 * asp, (1 - m[1] - T.mid[1]) * 2], uNum: num, uInt: Math.round(num) }, picT); }
    const live1 = T.off < 0 ? 1 : 0;
    pass(gl, G.beam, { uCells: cellTex, uAtlas: atlas, uPic: picT, uGrid: [cols, rows], uRes: [WIDE, lines], uPal: pal, uPicA: T.picA, uPanel: T.panel }, beamT);
    const tau = T.slow ? .16 : .045, hold = Math.exp(-dt / tau); pass(gl, G.phos, { uNew: beamT, uOld: phos.read, uK: [hold * .96, hold, hold * .92] }, phos.write); phos.swap();
    /* bloom, three sizes */
    let from = phos.read, tw = WIDE, th = lines; mips.forEach((m, i) => { pass(gl, G.down, { uT: from, uRes: [m.w, m.h], uTx: i ? [1 / tw, 1 / th] : [1.3 / m.w / 4, 1.3 / m.h / 4], uPad: i ? 0 : 1.3 }, m.write); m.swap(); for (let r = 0; r < (i === 1 ? 2 : 1); r++) { pass(gl, G.blur, { uT: m.read, uD: [(1 + r) / m.w, 0], uRes: [m.w, m.h] }, m.write); m.swap(); pass(gl, G.blur, { uT: m.read, uD: [0, (1 + r) / m.h], uRes: [m.w, m.h] }, m.write); m.swap(); } from = m.read; tw = m.w; th = m.h; });
    pass(gl, G.zone, { uT: mips[2].read }, zones);
    pass(gl, G.flux, { uOld: flux.read, uRes: [64, 48], uAt: T.at || [.5, .5], uPull: T.pull ? 1 - Math.exp(-dt * 5) : 0, uKeep: T.deg > .05 ? Math.exp(-dt * 5) : 1, uAsp: V.h[0] }, flux.write); flux.swap();
    const pr = stage.pr; px[0] = damp(px[0], P.user ? P.nx : Math.sin(t * .3) * .3, 3, dt); px[1] = damp(px[1], P.user ? P.ny : 0, 3, dt); const still = calm();
    pass(gl, G.view, { uPhos: phos.read, uB1: mips[0].read, uB2: mips[1].read, uB3: mips[2].read, uFlux: flux.read, uBase: plate.base, uSkin: plate.skin, uLa: plate.la, uLb: plate.lb, uRect: plate.rect, uZone: zones, uShade: V.shade, uC: [V.cx * pr, (stage.h - V.cy) * pr], uH: V.h, uRes: [cv.width, cv.height], uPow: T.pow, uS: V.S * pr, uLines: lines, uTime: still ? 1 : t, uDeg: T.deg, uTear: still ? 0 : T.tear, uRoll: T.roll, uMask: pr >= 1.4 ? .42 : .30, uPitch: V.S * pr * 2 * .955 / lines, uLed: T.off < 0 && !V.tall ? 1 : 0, uGain: 1.25 * T.glow, uDot: T.off > .2 ? smooth(.2, .32, T.off) * Math.exp(-(T.off - .3) * .85) : 0, uE: V.e, uHead: [px[0] * .5, px[1] * .3, 0], uLedAt: V.led });
    bed ||= sound.on ? sound.bed({ type: 'lowpass', f: 130, q: 4 }) : null; bed?.level(T.off < 0 ? .035 : 0);
  });
  window.__room = { T, V, sh, enter, get prog() { return prog; }, takeOver, get cells() { return cells; }, screen: () => { let s = ''; for (let y = 0; y < rows; y++) { for (let x = 0; x < cols; x++) { const c = cells[(y * cols + x) * 4]; s += c > 127 ? EXTRA[c - 128] : String.fromCharCode(c); } s += '\n'; } return s; } };
});
