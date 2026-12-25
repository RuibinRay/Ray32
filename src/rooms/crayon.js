/* 11 CRAYON. Draw something. It gets up and walks.
 * Wax goes down on the graphics card: every piece of a stroke leaves exactly the wax it should, and the
 * grain of the paper decides where it sticks. When a line closes, the shape inside it is found, blown up
 * like a cushion, takes its own drawing with it, grows legs and walks off. */
import { Stage, CAP, calm, params } from '../engine/stage.js';
import { room, start, el } from '../engine/frame.js';
import { context, Program, pass, texture, target, warm, GLSL } from '../engine/gl.js';
import { TAU, clamp, lerp, damp, smooth, Spring, hexLinear, rng } from '../engine/math.js';
import { wordPaths, wordSVG } from '../glyphs.js';

const CRAYONS = [['Red', '#d92c1e'], ['Orange', '#f28020'], ['Yellow', '#f9c21a'], ['Green', '#2f9b50'], ['Blue', '#2766d0'], ['Violet', '#7c4abf'], ['Pink', '#ee77a9'], ['Black', '#2b2623']];
const INK = CRAYONS.map(([, c]) => hexLinear(c));
const CELL = 10, TEXEL = 50, WIDE = 0.17;                 // grid cells and wax texels per unit, half the width of a line
const LEAN = 1.03, MANY = 7, TOOTH = 1 / 8.5;             // how far they stand up, how many live at once, size of the paper's grain
const L = unit([-0.60, -0.16, 0.78]);

/* ---------------------------------------------------------------- small vector things */
function unit(a) { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const persp = (fov, asp, n, f) => { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); };
const ortho = (w, h, n, f) => new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, 2 / (n - f), 0, 0, 0, (f + n) / (n - f), 1]);
const look = (e, at) => { const z = unit(sub(e, at)), x = unit(cross([0, 1, 0], z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]); };

/* ---------------------------------------------------------------- shaders */
const STROKE_VS = `layout(location = 0) in vec4 aAB; layout(location = 1) in vec4 aR; layout(location = 2) in vec3 aC; uniform vec2 uHalf;
out vec2 vL, vW; flat out vec4 vR; flat out vec3 vC; flat out float vN;
void main(){ vec2 d = aAB.zw - aAB.xy; float n = length(d), r = aR.x; vec2 t = n > 1e-5 ? d / n : vec2(1, 0), q = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vL = vec2(mix(-r, n + r, q.x), mix(-r, r, q.y)); vR = aR; vC = aC; vN = n; vW = aAB.xy + t * vL.x + vec2(-t.y, t.x) * vL.y; gl_Position = vec4(vW / uHalf, 0., 1.); }`;
/* how much wax one piece of a stroke leaves here: the time this spot spends under the round tip */
const STROKE = `in vec2 vL, vW; flat in vec4 vR; flat in vec3 vC; flat in float vN; uniform sampler2D uTooth;
void main(){
  float r = vR.x, y = vL.y / r, h = 1. - y * y; if (h <= 0.) discard; h = sqrt(h);
  float x = vL.x / r, n = vN / r, under = min(x + h, n) - max(x - h, 0.); if (under <= 0.) discard;
  float streak = texture(uTooth, vec2(y * .021 + vR.w, (vR.z + vL.x) * .004)).r * .65 + texture(uTooth, vec2(y * .055 - vR.w, (vR.z + vL.x) * .011)).r * .35;
  float grain = texture(uTooth, vW * TOOTH).r, a = 1. - exp(-under * vR.y * mix(.30, 1.55, smoothstep(.12, .85, streak)) * mix(.62, 1.40, smoothstep(.08, .70, grain)));
  o = vec4(vC * (.93 + .14 * streak) * a, a); }`.replace('TOOTH', TOOTH.toFixed(5));
const COPY = `uniform sampler2D uT; uniform vec4 uBox; void main(){ o = texture(uT, uBox.xy + uBox.zw * gl_FragCoord.xy); }`;
const LIFT_VS = `layout(location = 0) in vec3 aP; uniform vec2 uHalf, uBirth; void main(){ gl_Position = vec4((aP.xy + uBirth) / uHalf, 0., 1.); }`;
const LIFT = `uniform float uK; void main(){ o = vec4(0., 0., 0., uK); }`;

const LIGHT = `precision highp sampler2DShadow;
uniform sampler2DShadow uShadow; uniform sampler2D uDepth, uTooth; uniform mat4 uLVP; uniform vec2 uLs; uniform vec3 uEye; uniform vec4 uBall[40]; uniform vec3 uTint[40], uPool; uniform int uBalls, uSelf, uTaps;
const vec3 L = vec3(${L.map((v) => v.toFixed(5)).join(',')}), SUN = vec3(1., .930, .815) * 1.02, SKY = vec3(.900, .945, 1.) * .47, WARM = vec3(1., .905, .80) * .33, PAPER = vec3(.930, .895, .815);
const vec2 DISK[16] = vec2[16](vec2(.177, 0.), vec2(-.225, .207), vec2(.034, -.394), vec2(.285, .372), vec2(-.522, -.092), vec2(.494, -.314), vec2(-.166, .615), vec2(-.315, -.606), vec2(.685, .250), vec2(-.712, .294), vec2(.343, -.734), vec2(.254, .809), vec2(-.763, -.444), vec2(.895, -.183), vec2(-.541, .780), vec2(-.105, -.985));
${GLSL.tone}
/* the shadow is sharp where things touch and soft further away */
float sunny(vec3 p, vec3 n){
  vec3 c = (uLVP * vec4(p + n * .05, 1.)).xyz * .5 + .5; float a = 6.2832 * fract(52.98292 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), z = 0., k = 0.; mat2 R = mat2(cos(a), sin(a), -sin(a), cos(a));
  for (int i = 0; i < 8; i++) { float d = texture(uDepth, c.xy + R * DISK[i * 2 + 1] * uLs * .8).r; if (d < c.z - .0008) { z += d; k++; } }
  if (k < .5) return 1.;
  float w = clamp((c.z - z / k) * 70. * .13, .035, 1.1), s = 0.; for (int i = 0; i < uTaps; i++) s += texture(uShadow, vec3(c.xy + R * DISK[i] * w * uLs, c.z - .0005)); return s / float(uTaps); }
/* sky hidden by the bodies nearby, and the colour they throw back */
float sky(vec3 p, vec3 n, out vec3 tint){ float a = 1.; tint = vec3(0); for (int i = 0; i < uBalls; i++) { if (i / 4 == uSelf) continue; vec3 d = uBall[i].xyz - p; float r = abs(uBall[i].w), l = max(length(d), r * .8), k = clamp(dot(n, d) / l * .5 + .5, 0., 1.); k *= k * r * r / (l * l); if (uBall[i].w < 0.) k *= .0; k = min(k, .92); a *= 1. - k; tint += uTint[i] * k; } return a; }
/* wax sticks to the high grain first and fills the low grain only when it is pressed or repeated */
float wax(vec4 w, float h, out vec3 pig){ pig = w.rgb / max(w.a, .004) * mix(1.06, .90, w.a); float on = smoothstep(-.13, .13, w.a * 1.30 - (1. - h) * 1.10 - .05) * mix(.82, 1., smoothstep(.45, .95, w.a)); return max(on, w.a * .30); }
vec3 lamp(vec3 p){ vec2 q = (p.xy - uPool.xy) / uPool.z; return vec3(1.06 - .30 * dot(q, q)); }
vec3 develop(vec3 c){ c *= .80; c = mix(c, .74 + .26 * (1. - exp(-(c - .74) / .26)), step(.74, c)); return srgb(c); }
/* soft things: light creeps round the edge and warms up on the way */
vec3 soft(vec3 alb, vec3 N, vec3 P, float sh, float ao, vec3 tint, float gloss, float shine){ vec3 V = normalize(uEye - P), H = normalize(V + L); float nl = dot(N, L), nv = max(dot(N, V), 0.), low = 1. - smoothstep(0., 3.2, P.z);
  float w = clamp((nl + .32) / 1.32, 0., 1.), edge = smoothstep(-.32, .1, nl) * (1. - smoothstep(.1, .6, nl)); vec3 warm = mix(alb, sqrt(alb) * alb, .5) * vec3(1.12, .98, .90);
  vec3 c = SUN * w * mix(.0, 1., sh) * mix(alb, warm, edge * .7) * lamp(P), up = mix(WARM * (1. + .35 * low), SKY, N.z * .5 + .5) * (ao * (1. - .30 * low * (.5 - .5 * N.z)));
  c += up * alb + tint * alb * .55; float f = .04 + .96 * pow(1. - nv, 5.);
  c += SUN * sh * pow(max(dot(N, H), 0.), shine) * gloss * smoothstep(0., .2, nl) + (SKY * 1.5) * f * gloss * 1.4 * ao; return c; }`;

/* light on the paper, worked out once per spot of paper instead of once per pixel of the screen: r g b from the sky, a from the lamp */
const POOL = LIGHT + `uniform vec2 uHalf, uSize; const vec2 FINE[32] = vec2[32](vec2(0.1250,0.0000),vec2(-0.1596,0.1462),vec2(0.0244,-0.2784),vec2(0.2012,0.2625),vec2(-0.3693,-0.0653),vec2(0.3498,-0.2225),vec2(-0.1170,0.4352),vec2(-0.2231,-0.4296),vec2(0.4841,0.1768),vec2(-0.5036,0.2079),vec2(0.2428,-0.5188),vec2(0.1794,0.5720),vec2(-0.5408,-0.3134),vec2(0.6344,-0.1395),vec2(-0.3871,0.5507),vec2(-0.0894,-0.6902),vec2(0.5491,0.4628),vec2(-0.7389,0.0306),vec2(0.5390,-0.5363),vec2(-0.0361,0.7798),vec2(-0.5128,-0.6145),vec2(0.8124,0.1093),vec2(-0.6883,0.4789),vec2(0.1881,-0.8361),vec2(0.4350,0.7592),vec2(-0.8504,-0.2713),vec2(0.8261,-0.3817),vec2(-0.3579,0.8552),vec2(-0.3194,-0.8880),vec2(0.8499,0.4467),vec2(-0.9440,0.2489),vec2(0.5366,-0.8345)); void main(){
  vec3 p = vec3((gl_FragCoord.xy / uSize * 2. - 1.) * uHalf, 0.), c = (uLVP * vec4(p.xy, .02, 1.)).xyz * .5 + .5, tint; float z = 0., k = 0., s = 1.; int step = 32 / uTaps;
  for (int i = 0; i < 32; i += 2) { float d = texture(uDepth, c.xy + FINE[i] * uLs * .85).r; if (d < c.z - .0008) { z += d; k++; } }
  if (k > .5) { float w = clamp((c.z - z / k) * 9.1, .04, 1.2); s = 0.; for (int i = 0; i < 32; i += step) s += texture(uShadow, vec3(c.xy + FINE[i] * w * uLs, c.z - .0005)); s /= float(uTaps); }
  float ao = sky(p, vec3(0, 0, 1), tint); o = vec4((SKY + WARM * .55) * ao + tint * .55, s); }`;
const SHEET_VS = `uniform mat4 uVP; out vec3 vP; void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1.; vP = vec3(p * 90., 0.); gl_Position = uVP * vec4(vP, 1.); }`;
const SHEET = LIGHT + `in vec3 vP; uniform sampler2D uWax, uLit; uniform vec2 uHalf; uniform float uPart; void main(){
  vec2 p = vP.xy, t = p * ${TOOTH.toFixed(5)}; float e = .0022, h = texture(uTooth, t).r, hx = texture(uTooth, t + vec2(e, 0)).r - h, hy = texture(uTooth, t + vec2(0, e)).r - h, cloud = texture(uTooth, p * .013).r * .5 + texture(uTooth, p * .031 + .4).r * .5;
  vec4 w = texture(uWax, p / uHalf * .5 + .5); vec2 q = abs(p) - uHalf; if (max(q.x, q.y) > 0.) w = vec4(0); vec3 pig; float c = wax(w, h, pig);
  vec3 N = normalize(vec3(-vec2(hx, hy) * mix(.55, .38, c), 1.)), V = normalize(uEye - vP), H = normalize(V + L), alb = mix(PAPER * (.985 + .03 * (h - .5) + .05 * (cloud - .5)), pig * (.93 + .14 * h), c);
  vec4 lit = texture(uLit, clamp(p / uHalf * .5 + .5, .002, .998) * uPart); float sh = lit.a;
  vec3 col = alb * (SUN * sh * max(dot(N, L), 0.) * 1.28 * lamp(vP) + lit.rgb);
  col += SUN * sh * c * w.a * (pow(max(dot(N, H), 0.), 14.) * .035) + SKY * c * w.a * .02; o = vec4(develop(col), 1.); }`;

const PUFF = `uniform mat4 uM; uniform vec4 uPuff, uJelly;
vec3 bend(vec3 p){ float h = p.y / uPuff.w, a = uJelly.y * h, c = cos(a), s = sin(a); p.xz = mat2(c, s, -s, c) * p.xz; p.x += uJelly.x * h * h; return p; }`;
const TOY_VS = `layout(location = 0) in vec3 aP; layout(location = 1) in vec2 aG; uniform mat4 uVP; ${PUFF}
out vec2 vQ, vG; out vec3 vP; out float vU, vA; flat out float vF;
void main(){ vF = gl_InstanceID == 0 ? 1. : -1.; float k = (vF > 0. ? uPuff.y : uPuff.z) * uPuff.x; vQ = aP.xy; vG = aG; vU = aP.z; vA = uJelly.y * aP.y / uPuff.w; vP = (uM * vec4(bend(vec3(aP.xy, vF * k * sqrt(max(aP.z, 0.)))), 1.)).xyz; gl_Position = uVP * vec4(vP, 1.); }`;
const TOY = LIGHT + `in vec2 vQ, vG; in vec3 vP; in float vU, vA; flat in float vF; uniform sampler2D uSkin; uniform vec4 uBox, uPuff; uniform vec2 uBirth; uniform mat3 uN; void main(){
  float k = (vF > 0. ? uPuff.y : uPuff.z) * uPuff.x, z = k * sqrt(max(vU, 0.)), h = texture(uTooth, (vQ + uBirth) * ${TOOTH.toFixed(5)}).r, e = .0022, hx = texture(uTooth, (vQ + uBirth) * ${TOOTH.toFixed(5)} + vec2(e, 0)).r - h, hy = texture(uTooth, (vQ + uBirth) * ${TOOTH.toFixed(5)} + vec2(0, e)).r - h;
  vec3 n = normalize(vec3(-k * k * vG, 2. * z * vF + 2e-3 * vF)), pig, tint; vec4 w = texture(uSkin, (vQ - uBox.xy) / uBox.zw); float c = wax(w, h, pig); n = normalize(n + vec3(-hx, -hy, 0.) * mix(.45, .32, c));
  float ca = cos(vA), sa = sin(vA); n.xz = mat2(ca, sa, -sa, ca) * n.xz; vec3 N = normalize(uN * n), P = vP; float sh = sunny(P, N), ao = sky(P, N, tint);
  vec3 alb = mix(PAPER * (.985 + .03 * (h - .5)), pig * (.93 + .14 * h), c); float seam = 1. - .22 * (1. - smoothstep(0., .10, z)) * smoothstep(.2, 1., uPuff.x);
  vec3 col = soft(alb * seam, N, P, sh, ao, tint, mix(.035, .16, c * w.a), mix(9., 26., c));
  vec3 flatly = alb * (SUN * sh * max(L.z, 0.) * 1.28 * lamp(P) + (SKY + WARM * .55) * ao); o = vec4(develop(mix(flatly, col, smoothstep(.0, .35, uPuff.x))), 1.); }`;

const LIMB_VS = `layout(location = 0) in vec4 aT; uniform mat4 uVP; uniform vec3 uA, uB, uC; uniform vec2 uR; out vec3 vP, vN; out float vT;
void main(){ float t = aT.x, s = 1. - t; vT = t; vec3 c = uA * s * s + uB * 2. * s * t + uC * t * t, D = normalize((uB - uA) * s + (uC - uB) * t + 1e-5), S = normalize(cross(D, vec3(.13, 1., .07))), U = cross(S, D); vN = S * aT.y + U * aT.z; vP = c + vN * mix(uR.x, uR.y, t); gl_Position = uVP * vec4(vP, 1.); }`;
const LIMB = LIGHT + `in vec3 vP, vN; in float vT; uniform vec3 uInk; void main(){ vec3 N = normalize(vN), tint; float sh = sunny(vP, N), ao = sky(vP, N, tint) * mix(.55, 1., smoothstep(.0, .7, vT)); o = vec4(develop(soft(uInk, N, vP, sh, ao, tint, .22, 34.)), 1.); }`;
const BLOB_VS = `layout(location = 0) in vec4 aT; uniform mat4 uVP, uM; out vec3 vP, vN, vL; void main(){ vL = aT.xyz; vP = (uM * vec4(aT.xyz, 1.)).xyz; vN = uM[0].xyz * aT.x / dot(uM[0].xyz, uM[0].xyz) + uM[1].xyz * aT.y / dot(uM[1].xyz, uM[1].xyz) + uM[2].xyz * aT.z / dot(uM[2].xyz, uM[2].xyz); gl_Position = uVP * vec4(vP, 1.); }`;
const FOOT = LIGHT + `in vec3 vP, vN, vL; uniform vec3 uInk; void main(){ vec3 N = normalize(vN), tint; float sh = sunny(vP, N), ao = sky(vP, N, tint) * smoothstep(-.9, .5, vL.z); o = vec4(develop(soft(uInk, N, vP, sh, ao, tint, .30, 40.)), 1.); }`;
/* an eye: white, a pupil that follows, a lid in the colour of the drawing, and one window of light */
const EYE = LIGHT + `in vec3 vP, vN, vL; uniform vec3 uInk, uLook; uniform float uLid; void main(){ vec3 N = normalize(vN), l = normalize(vL), tint, V = normalize(uEye - vP), R = reflect(-V, N); float sh = sunny(vP, N), ao = sky(vP, N, tint), d = acos(clamp(dot(l, normalize(uLook)), -1., 1.)), aa = fwidth(d) + .01;
  float pupil = 1. - smoothstep(.62 - aa, .62 + aa, d), shut = smoothstep(.1, -.35, uLid), lid = max(smoothstep(-.02, .02, l.y - uLid), shut), lash = shut * smoothstep(.13, .08, abs(l.y - uLid + l.x * l.x * .22)); vec3 alb = mix(vec3(.93, .92, .89), vec3(.013, .012, .014), pupil); vec3 col = soft(alb, N, vP, mix(.45, 1., sh), ao, tint, .05, 60.);
  vec3 lo = normalize(uLook), g1 = normalize(lo + vec3(-.38, .42, 0.)), g2 = normalize(lo + vec3(.34, -.36, 0.)); float win = smoothstep(.215, .165, acos(clamp(dot(l, g1), -1., 1.))) + .4 * smoothstep(.12, .08, acos(clamp(dot(l, g2), -1., 1.))); col = mix(col, vec3(1.2, 1.18, 1.12), clamp(win, 0., 1.) * .96); col = mix(col, soft(mix(uInk, uInk * .12 + vec3(.006), lash), N, vP, sh, ao, tint, .16, 26.), lid);
  o = vec4(develop(col), 1.); }`;
const TOOL_VS = `layout(location = 0) in vec4 aT; layout(location = 1) in vec2 aN; uniform mat4 uVP, uM; out vec3 vP, vN; out vec3 vL; void main(){ float a = aT.x * 6.283185, c = cos(a), s = sin(a); vL = vec3(aT.x, aT.z, aT.w); vP = (uM * vec4(c * aT.y, s * aT.y, aT.z, 1.)).xyz; vN = mat3(uM) * vec3(c * aN.x, s * aN.x, aN.y); gl_Position = uVP * vec4(vP, 1.); }`;
const TOOL = LIGHT + `in vec3 vP, vN, vL; uniform vec3 uInk; uniform sampler2D uPrint; void main(){ vec3 N = normalize(vN), tint; float label = step(.5, vL.z), ink = texture(uPrint, vec2(vL.x, (vL.y - 1.5) / 4.6)).r * label, g = texture(uTooth, vec2(vL.x * .4, vL.y * .1)).r; float sh = sunny(vP, N), ao = sky(vP, N, tint);
  vec3 alb = mix(uInk * (.94 + .12 * g), mix(uInk * .94 + .025, vec3(.018, .016, .016), ink), label); o = vec4(develop(soft(alb, N, vP, sh, ao, tint, mix(.42, .12, label), mix(46., 14., label))), 1.); }`;
const NONE = `#version 300 es\nprecision mediump float; void main(){}`;

/** Wait until the graphics card has done everything it was given, without stopping the page. */
const settle = async (gl) => { const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); while (gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED) await new Promise((r) => setTimeout(r, 8)); gl.deleteSync(f); };

/* ---------------------------------------------------------------- the paper's grain: noise at two sizes, evened out so that every height is equally common */
async function grain(n = 512) {
  const r = rng(5), blur = (a, s) => { const k = [], R = Math.ceil(s * 2.6); let sum = 0; for (let i = -R; i <= R; i++) { const v = Math.exp(-i * i / (2 * s * s)); k.push(v); sum += v; } let b = a; for (const [dx, dy] of [[1, 0], [0, 1]]) { const o = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0; for (let i = -R; i <= R; i++) v += b[((y + dy * i) & (n - 1)) * n + ((x + dx * i) & (n - 1))] * k[i + R]; o[y * n + x] = v / sum; } b = o; } let q = 0; for (const v of b) q += v * v; q = Math.sqrt(q / b.length); return b.map((v) => v / q); };
  const white = () => Float32Array.from({ length: n * n }, () => r() - 0.5), rest = () => new Promise((ok) => setTimeout(ok)), a = blur(white(), 1.25); await rest(); const b = blur(white(), 3.4); await rest(); const v = a.map((x, i) => x + b[i] * 0.55), bins = new Uint32Array(4096), at = (x) => clamp(Math.floor((x + 5) * 409.6), 0, 4095);
  for (const x of v) bins[at(x)]++; for (let i = 1; i < 4096; i++) bins[i] += bins[i - 1]; return Uint8Array.from(v, (x) => bins[at(x)] / v.length * 255);
}

/* ---------------------------------------------------------------- figures for the autopilot: corners are marked, everything else is a curve */
const curve = (pts, closed = true) => { const n = pts.length, out = [], g = (i) => pts[closed ? ((i % n) + n) % n : clamp(i, 0, n - 1)];
  for (let i = 0; i < (closed ? n : n - 1); i++) { const b = g(i), c = g(i + 1), a = b[2] ? b : g(i - 1), d = c[2] ? c : g(i + 2), m = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 0.16)); for (let k = 0; k < m; k++) { const f = k / m; out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f * f * f))); } }
  if (closed) out.push(out[0], out[1], out[2]); else out.push(pts[n - 1].slice(0, 2)); return out; };
const ring = (x, y, r, n = 9) => curve(Array.from({ length: n }, (_, i) => [x + r * Math.cos(i / n * TAU + 1), y + r * Math.sin(i / n * TAU + 1)]));
/** Fill a shape the way a child does: one long zigzag, not quite inside the lines. */
function hatch(poly, ang, step, inset, seed = 3) {
  const r = rng(seed), c = Math.cos(ang), s = Math.sin(ang), P = poly.map(([x, y]) => [x * c + y * s, y * c - x * s]), ys = P.map((p) => p[1]), done = []; let live = [];
  for (let y = Math.min(...ys) + inset, k = 0; y < Math.max(...ys) - inset * 0.7; y += step, k++) { const xs = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if ((a[1] <= y) !== (b[1] <= y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); } xs.sort((a, b) => a - b); const next = [];
    for (let i = 0; i + 1 < xs.length; i += 2) { const a = xs[i] + inset * 0.8, b = xs[i + 1] - inset * 0.8; if (b - a < 0.05) continue; let q = live.find((l) => !l.used && Math.min(l.b, b) - Math.max(l.a, a) > 0.3 * Math.min(l.b - l.a, b - a)); if (!q) { q = { pts: [], k: 0 }; done.push(q); } else q.used = true; q.k++; q.a = a; q.b = b; q.pts.push([(q.k & 1 ? a : b) + (r() - 0.5) * 0.22, y + (r() - 0.5) * 0.05]); next.push(q); }
    for (const l of next) l.used = false; live = next; }
  return done.filter((q) => q.pts.length > 1).map((q) => q.pts.map(([x, y]) => [x * c - y * s, y * c + x * s]));
}
const STAR = Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + i * TAU / 10 + 0.05, r = i & 1 ? 1.42 : 2.95; return [Math.cos(a) * r, Math.sin(a) * r + 2.45, 1]; });
const CAT = [[-1.18, 3.5], [-1.42, 5.25, 1], [-0.52, 4.62], [0.02, 4.56], [0.56, 4.62], [1.42, 5.25, 1], [1.2, 3.5], [1.02, 2.72], [1.62, 1.75], [1.86, 0.62], [1.3, 0.02], [0, -0.1], [-1.3, 0.02], [-1.86, 0.62], [-1.62, 1.75], [-1.02, 2.72]];
const ROCKET = [[0, 5.9, 1], [0.98, 4.35], [1.2, 2.7], [1.0, 1.05, 1], [-1.0, 1.05, 1], [-1.2, 2.7], [-0.98, 4.35]];
const HEART = [[0, 0, 1], [1.7, 1.5], [2.35, 3.0], [1.75, 4.15], [0.72, 4.15], [0, 3.2, 1], [-0.72, 4.15], [-1.75, 4.15], [-2.35, 3.0], [-1.7, 1.5]];
const FISH = [[-2.5, 1.9], [-1.2, 3.35], [0.8, 3.2], [2.0, 2.1, 1], [3.1, 3.3, 1], [2.85, 1.85], [3.1, 0.5, 1], [2.0, 1.75, 1], [0.8, 0.55], [-1.2, 0.5]];
const SHROOM = [[-0.8, 0.05], [-0.62, 1.0], [-0.72, 2.0, 1], [-2.35, 1.9, 1], [-2.1, 3.4], [-0.9, 4.55], [0.9, 4.55], [2.1, 3.4], [2.35, 1.9, 1], [0.72, 2.0, 1], [0.62, 1.0], [0.8, 0.05], [0, -0.1]];
const FIGURES = {
  star() { const o = curve(STAR); return [[1, o], ...hatch(STAR, 0.62, 0.235, 0.34).map((p) => [2, p])]; },
  cat() { const o = curve(CAT), tail = curve([[1.5, 0.35], [2.7, 0.35], [3.25, 1.3], [2.95, 2.35], [3.35, 3.0]], false); return [[7, o], [7, tail], [7, tail.map(([x, y]) => [x + 0.17, y - 0.13])], ...hatch(o, 0.5, 0.24, 0.34, 8).map((p) => [1, p]), [7, [[-0.36, 4.42], [-0.3, 3.95]]], [7, [[0, 4.4], [0, 3.86]]], [7, [[0.36, 4.42], [0.3, 3.95]]], [7, [[-1.6, 1.62], [-0.95, 1.5]]], [7, [[-1.72, 1.12], [-0.98, 1.02]]], [7, [[1.6, 1.62], [0.95, 1.5]]], [7, [[1.72, 1.12], [0.98, 1.02]]]]; },
  rocket() { const o = curve(ROCKET), fin = (s) => curve([[1.02 * s, 2.3, 1], [2.15 * s, 1.15, 1], [2.05 * s, 0.1, 1], [0.98 * s, 1.1, 1]]), nose = [[-0.86, 4.55], [0.86, 4.55], [0, 5.75]]; return [[4, o], [0, fin(1)], [0, fin(-1)], ...hatch(fin(1), 1.1, 0.22, 0.24).map((p) => [0, p]), ...hatch(fin(-1), -1.1, 0.22, 0.24).map((p) => [0, p]), ...hatch(nose, 0.1, 0.2, 0.2).map((p) => [0, p]), [4, ring(0, 2.15, 0.46)], ...hatch(ring(0, 2.15, 0.42), 0.6, 0.18, 0.12).map((p) => [2, p]), [1, [[-0.62, 0.95], [-0.42, 0.0], [-0.2, 0.62], [0, -0.35], [0.2, 0.62], [0.42, 0.0], [0.62, 0.95]]], [2, [[-0.4, 0.85], [-0.2, 0.3], [0, 0.7], [0.2, 0.3], [0.4, 0.85]]]]; },
  heart() { const o = curve(HEART); return [[0, o], ...hatch(o, 0.7, 0.23, 0.32, 5).map((p) => [6, p])]; },
  fish() { const o = curve(FISH); return [[3, o], ...hatch(o, 1.25, 0.24, 0.32, 6).map((p) => [4, p]), [2, curve([[-0.9, 2.9], [-0.55, 1.95], [-0.9, 1.0]], false)], [2, curve([[0, 2.95], [0.35, 1.95], [0, 1.0]], false)]]; },
  shroom() { const o = curve(SHROOM); return [[7, o], ...hatch(o.filter((p) => p[1] > 1.95), 0.35, 0.23, 0.32, 9).map((p) => [0, p]), [6, [[-0.35, 0.3], [0.35, 0.55], [-0.3, 0.85], [0.35, 1.15], [-0.35, 1.45], [0.4, 1.7]]]]; },
};

start(async () => {
  window.__ready = false;
  const { ui, sound, hint } = room(), stage = new Stage({ dpr: 2, budget: 3.2 }), P = stage.pointer, gl = context(stage.canvas, { antialias: true });
  stage.canvas.setAttribute('aria-label', 'A sheet of paper. Draw a closed shape with a crayon and it gets up and walks.');
  const list = { pool: [POOL], sheet: [SHEET, SHEET_VS], toy: [TOY, TOY_VS], limb: [LIMB, LIMB_VS], foot: [FOOT, BLOB_VS], eye: [EYE, BLOB_VS], tool: [TOOL, TOOL_VS], toyS: [NONE, TOY_VS], limbS: [NONE, LIMB_VS], blobS: [NONE, BLOB_VS], toolS: [NONE, TOOL_VS], stroke: [STROKE, STROKE_VS], copy: [COPY], lift: [LIFT, LIFT_VS] };
  await settle(gl); const aniso = gl.getExtension('EXT_texture_filter_anisotropic'), G = {}; for (const k in list) G[k] = new Program(gl, ...list[k]);
  const DET = CAP ? rng(11) : Math.random, rand = (a = 0, b = 1) => a + (b - a) * DET();

  /* --- meshes and pictures */
  const mesh = (v, ix, sizes) => { const vao = gl.createVertexArray(), bufs = [gl.createBuffer(), gl.createBuffer()], stride = sizes.reduce((a, b) => a + b) * 4; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, bufs[0]); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); sizes.reduce((o, s, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, stride, o * 4); return o + s; }, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufs[1]); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, n: ix.length, free() { gl.deleteVertexArray(vao); bufs.forEach((b) => gl.deleteBuffer(b)); } }; };
  const quads = (a, b) => { const ix = []; for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const q = i * (b + 1) + j; ix.push(q, q + b + 1, q + 1, q + 1, q + b + 1, q + b + 2); } return ix; };
  const tube = (() => { const v = []; for (let i = 0; i <= 10; i++) for (let j = 0; j <= 12; j++) v.push(i / 10, Math.cos(j / 12 * TAU), Math.sin(j / 12 * TAU), 0); return mesh(v, quads(10, 12), [4]); })();
  const blob = (() => { const v = []; for (let i = 0; i <= 18; i++) for (let j = 0; j <= 26; j++) { const a = i / 18 * Math.PI, b = j / 26 * TAU; v.push(Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a), 0); } return mesh(v, quads(18, 26), [4]); })();
  const stick = (() => { const prof = [[0, 0.0, 0, -1, 0], [0.12, 0.02, 0.3, -1, 0], [0.155, 0.06, 1, -0.5, 0], [0.36, 1.0, 1, -0.24, 0], [0.42, 1.12, 0.7, -0.7, 0], [0.43, 1.2, 1, 0, 0], [0.43, 1.5, 1, 0, 0], [0.47, 1.5, 0.6, -0.8, 1], [0.475, 1.54, 1, 0, 1], [0.475, 6.06, 1, 0, 1], [0.47, 6.1, 0.6, 0.8, 1], [0.43, 6.1, 1, 0, 0], [0.43, 6.42, 1, 0, 0], [0.38, 6.5, 0.6, 0.8, 0], [0, 6.52, 0, 1, 0]], v = []; for (const [r, z, nr, nz, l] of prof) for (let j = 0; j <= 28; j++) { const q = Math.hypot(nr, nz); v.push(j / 28, r, z, l, nr / q, nz / q); } return mesh(v, quads(prof.length - 1, 28), [4, 2]); })();
  const print = (() => { const c = document.createElement('canvas'); c.width = 320; c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 320, 512); g.fillStyle = g.strokeStyle = '#fff'; g.lineWidth = 7; for (const [y, s] of [[34, 1], [478, -1]]) { g.fillRect(0, y - 9, 320, 18); g.beginPath(); for (let x = -4; x <= 324; x += 4) g.lineTo(x, y + s * 32 + Math.sin(x / 320 * TAU * 8) * 7); g.stroke(); } const w = wordPaths('RAY'); for (const x of [53, 160, 267]) { g.save(); g.translate(x, 256); g.rotate(Math.PI / 2); g.scale(0.66, -0.66); g.translate(-w.width / 2, -50); for (const i of w.items) { g.save(); g.translate(i.x, 0); g.fill(i.path); g.restore(); } g.restore(); } return texture(gl, c, { mip: true, wrap: gl.REPEAT }); })();
  const tooth = texture(gl, null, { w: 512, h: 512, format: 'r8', data: await grain(), mip: true, wrap: gl.REPEAT }); if (aniso) { gl.bindTexture(gl.TEXTURE_2D, tooth.tex); gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); }
  const SM = 2048, depth = gl.createTexture(), sfb = gl.createFramebuffer(), bare = gl.createSampler(); gl.bindTexture(gl.TEXTURE_2D, depth); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SM, SM); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.samplerParameteri(bare, k, v); gl.bindSampler(13, bare);
  gl.bindFramebuffer(gl.FRAMEBUFFER, sfb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0); gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null); await settle(gl); await warm(); for (const k in G) { if (G[k].u.uShadow) G[k].u.uShadow.unit = 14; if (G[k].u.uDepth) G[k].u.uDepth.unit = 13; }

  /* --- the sheet, seen from above and a little from the front */
  const FAR = CAP && params.has('far'); /* for the trailer upright: from further away, so that all three have room between two lines of text */
  const FOV = 0.42, UP = 1.05, cam = { e: [0, 0, 1], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }; let VP = null, LVP = null, ls = [0.01, 0.01], dist = 50, portrait = false, half = [1, 1], paper = null, area = { x0: -12, x1: 12, y0: -4, y1: 6 }, sway = [0, 0], mid = [0, 0.6, 0];
  const grid = { w: 0, h: 0, ink: null, hue: null };
  const camera = (dt) => { const q = P.user && !calm() && !pen.on ? [clamp(P.nx, -1, 1), clamp(P.ny, -1, 1)] : pen.on ? null : [0, 0]; if (q) { sway[0] = damp(sway[0], q[0] * 0.035, 2, dt); sway[1] = damp(sway[1], q[1] * 0.02, 2, dt); } const u = UP + sway[1], a = sway[0], d = [Math.sin(a) * Math.cos(u), -Math.cos(a) * Math.cos(u), Math.sin(u)]; cam.e = [0, 1, 2].map((i) => mid[i] + d[i] * dist); cam.z = d; cam.x = unit(cross([0, 1, 0], d)); cam.y = cross(d, cam.x); VP = mul(persp(FOV, stage.w / stage.h, dist * 0.4, dist * 1.9), look(cam.e, mid)); };
  const place = (x, y, z = 0) => { const k = Math.tan(FOV / 2), sx = (x / stage.w * 2 - 1) * k * stage.w / stage.h, sy = (1 - y / stage.h * 2) * k, d = [0, 1, 2].map((i) => cam.x[i] * sx + cam.y[i] * sy - cam.z[i]), s = (z - cam.e[2]) / d[2]; return [cam.e[0] + d[0] * s, cam.e[1] + d[1] * s]; };
  const project = (x, y, z = 0) => { const w = VP[3] * x + VP[7] * y + VP[11] * z + VP[15]; return [((VP[0] * x + VP[4] * y + VP[8] * z + VP[12]) / w * 0.5 + 0.5) * stage.w, (0.5 - (VP[1] * x + VP[5] * y + VP[9] * z + VP[13]) / w * 0.5) * stage.h]; };

  /* --- laying down wax */
  let wakeAt = 0, clock = 0;
  const CAPN = 6000, segs = new Float32Array(CAPN * 11), segVao = gl.createVertexArray(), segBuf = gl.createBuffer(); let segN = 0; gl.bindVertexArray(segVao); gl.bindBuffer(gl.ARRAY_BUFFER, segBuf); gl.bufferData(gl.ARRAY_BUFFER, segs.byteLength, gl.DYNAMIC_DRAW); [[4, 0], [4, 4], [3, 8]].forEach(([s, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, 44, o * 4); gl.vertexAttribDivisor(i, 1); }); gl.bindVertexArray(null);
  const flush = () => { if (!segN) return; gl.bindFramebuffer(gl.FRAMEBUFFER, paper.fb); gl.viewport(0, 0, paper.w, paper.h); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); G.stroke.use().set({ uHalf: half, uTooth: tooth }); gl.bindVertexArray(segVao); gl.bindBuffer(gl.ARRAY_BUFFER, segBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, segs.subarray(0, segN * 11)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, segN); gl.disable(gl.BLEND); segN = 0; };
  const put = (ax, ay, bx, by, r, p, s, seed, c) => { if (segN >= CAPN) flush(); segs.set([ax, ay, bx, by, r, p, s, seed, c[0], c[1], c[2]], segN++ * 11); };
  const mark = (ax, ay, bx, by, r, hue) => { const X = (v) => (v + half[0]) * CELL, Y = (v) => (v + half[1]) * CELL, x0 = Math.max(1, Math.floor(X(Math.min(ax, bx) - r))), x1 = Math.min(grid.w - 2, Math.ceil(X(Math.max(ax, bx) + r))), y0 = Math.max(1, Math.floor(Y(Math.min(ay, by) - r))), y1 = Math.min(grid.h - 2, Math.ceil(Y(Math.max(ay, by) + r))), dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1e-9;
    if (!page.on) Object.assign(page, { on: true, x0: ax, x1: ax, y0: ay, y1: ay, t: clock, fresh: true }); page.x0 = Math.min(page.x0, ax, bx); page.x1 = Math.max(page.x1, ax, bx); page.y0 = Math.min(page.y0, ay, by); page.y1 = Math.max(page.y1, ay, by);
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const px = (i + 0.5) / CELL - half[0] - ax, py = (j + 0.5) / CELL - half[1] - ay, k = clamp((px * dx + py * dy) / l2), q = Math.hypot(px - dx * k, py - dy * k); if (q < r) { const o = j * grid.w + i; grid.ink[o] = 1; if (!grid.hue[o]) grid.hue[o] = hue + 1; } } };
  const page = { on: false, x0: 0, x1: 0, y0: 0, y1: 0, t: 0 };
  const pen = { on: false, x: 0, y: 0, s: 0, seed: 0, hue: 0, p: 1, mx: 0, my: 0, fast: 0, count: 0 };
  const penDown = (x, y, hue) => { Object.assign(pen, { on: true, x, y, mx: x, my: y, s: rand() * 40, seed: rand(), hue, p: 1 }); pen.count++; wakeAt = 0; };
  const penTo = (x, y, press = 1, live = true) => { const dx = x - pen.x, dy = y - pen.y, l = Math.hypot(dx, dy); if (l < 0.012) return; const n = Math.ceil(l / 0.24), c = INK[pen.hue]; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n; put(pen.x + dx * a, pen.y + dy * a, pen.x + dx * b, pen.y + dy * b, WIDE * (0.94 + 0.1 * Math.sin(pen.s * 1.7)), 1.15 * press * (0.86 + 0.2 * Math.sin(pen.s * 0.9 + pen.seed * 9)), pen.s, pen.seed, c); pen.s += l / n;
      if (rand() < 0.10) { const w = rand(0, TAU), q = WIDE * rand(1, 2.1), ux = pen.x + dx * b + Math.cos(w) * q, uy = pen.y + dy * b + Math.sin(w) * q; put(ux, uy, ux + rand(-0.04, 0.04), uy + rand(-0.04, 0.04), rand(0.018, 0.04), 3, 0, rand(), c); } }
    if (live) mark(pen.x, pen.y, x, y, WIDE + 0.03, pen.hue); pen.x = x; pen.y = y; };
  const penUp = () => { pen.on = false; };
  const sketch = (figure, x, y, k = 1, live = true) => { for (const [hue, pts] of FIGURES[figure]()) { penDown(x + pts[0][0] * k, y + pts[0][1] * k, hue); for (const [a, b] of pts) penTo(x + a * k, y + b * k, 1, live); penUp(); } flush(); };

  /* --- finding shapes: pour water in from outside, and what stays dry belongs to the drawing */
  function shapes(force) {
    const { w, h, ink } = grid; let x0 = w, x1 = 0, y0 = h, y1 = 0; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (ink[j * w + i]) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; } if (x1 < x0) return [];
    const g = force ? 1 : 2, pad = g + 3; x0 -= pad; y0 -= pad; const W = x1 - x0 + 1 + pad, H = y1 - y0 + 1 + pad, at = (i, j) => { i += x0; j += y0; return i < 0 || j < 0 || i >= w || j >= h ? 0 : ink[j * w + i]; };
    const line = new Uint8Array(W * H), wet = new Uint8Array(W * H), lab = new Int32Array(W * H), stack = [W];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (at(i, j)) for (let b = -g; b <= g; b++) for (let a = -g; a <= g; a++) if (a * a + b * b <= g * g + 1) { const X = i + a, Y = j + b; if (X >= 0 && Y >= 0 && X < W && Y < H) line[Y * W + X] = 1; }
    wet.fill(1, 0, W); wet.fill(1, W * (H - 1));
    while (stack.length) {
      const o = stack.pop();
      for (const q of [o - 1, o + 1, o - W, o + W])
        if (!wet[q] && !line[q]) { wet[q] = 1; stack.push(q); }
    }
    /* take back what the thick line added on the outside */
    const solid = new Uint8Array(W * H); for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const o = j * W + i; if (wet[o]) continue; let dry = true; if (!at(i, j)) for (const q of g > 1 ? [o - 1, o + 1, o - W, o + W, o - 2, o + 2, o - 2 * W, o + 2 * W] : [o - 1, o + 1, o - W, o + W]) if (wet[q]) dry = false; solid[o] = dry ? 1 : 0; }
    const found = []; for (let s = 0; s < W * H; s++) if (solid[s] && !lab[s]) { const id = found.length + 1, c = { id, area: 0, hole: 0, x0: W, x1: 0, y0: H, y1: 0, hues: new Int32Array(9) }; stack.push(s); lab[s] = id; while (stack.length) { const o = stack.pop(), i = o % W, j = (o - i) / W; c.area++; if (!line[o]) c.hole++; c.x0 = Math.min(c.x0, i); c.x1 = Math.max(c.x1, i); c.y0 = Math.min(c.y0, j); c.y1 = Math.max(c.y1, j); if (at(i, j)) { const near = !solid[o - 2] || !solid[o + 2] || !solid[o - 2 * W] || !solid[o + 2 * W]; c.hues[grid.hue[(j + y0) * w + i + x0]] += near ? 6 : 1; } for (const q of [o - 1, o + 1, o - W, o + W]) if (solid[q] && !lab[q]) { lab[q] = id; stack.push(q); } } found.push(c); }
    return found.filter((c) => (force ? c.area > 45 && Math.max(c.x1 - c.x0, c.y1 - c.y0) > 7 : c.hole > 70)).map((c) => ({ ...c, lab, W, ox: x0, oy: y0 }));
  }

  /* --- blowing one up: solve for a cushion over the shape, then turn it into triangles */
  function cushion(c) {
    const pad = 4, w0 = c.x1 - c.x0 + 1 + 2 * pad, h0 = c.y1 - c.y0 + 1 + 2 * pad; let src = new Float32Array(w0 * h0); for (let j = 0; j < h0; j++) for (let i = 0; i < w0; i++) { const X = i + c.x0 - pad, Y = j + c.y0 - pad; src[j * w0 + i] = X >= 0 && Y >= 0 && X < c.W && c.lab[Y * c.W + X] === c.id ? 1 : 0; }
    for (let k = 0; k < 3; k++) { const o = src.slice(); for (let j = 1; j < h0 - 1; j++) for (let i = 1; i < w0 - 1; i++) { const q = j * w0 + i; o[q] = (src[q] * 4 + (src[q - 1] + src[q + 1] + src[q - w0] + src[q + w0]) * 2 + src[q - w0 - 1] + src[q - w0 + 1] + src[q + w0 - 1] + src[q + w0 + 1]) / 16; } src = o; }
    const S = Math.max(0.7, Math.max(w0, h0) / 78), w = Math.ceil((w0 - 1) / S), h = Math.ceil((h0 - 1) / S), step = S / CELL, ISO = 0.42, F = new Float32Array(w * h), n = w * h;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = Math.min(i * S, w0 - 1.001), y = Math.min(j * S, h0 - 1.001), a = Math.floor(x), b = Math.floor(y), fx = x - a, fy = y - b, q = b * w0 + a; F[j * w + i] = lerp(lerp(src[q], src[q + 1], fx), lerp(src[q + w0], src[q + w0 + 1], fx), fy) - ISO; }
    /* the surface u bulges by the same amount everywhere (its Laplacian is -4) and is held down along the outline; sqrt(u) is the height */
    const dirs = [1, -1, w, -w], T = new Float32Array(n * 4), U = new Float32Array(n), inside = []; for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const q = j * w + i; if (F[q] > 0) { inside.push(q); for (let d = 0; d < 4; d++) { const f = F[q + dirs[d]]; T[q * 4 + d] = f > 0 ? 1 : clamp(F[q] / (F[q] - f), 0.08, 1); } } }
    const om = 2 / (1 + Math.sin(Math.PI / Math.max(w, h))), hh = 2 * step * step; for (let k = 0; k < 130; k++) for (const q of inside) { const a = T[q * 4], b = T[q * 4 + 1], e = T[q * 4 + 2], d = T[q * 4 + 3], v = (((a === 1 ? U[q + 1] : 0) / a + (b === 1 ? U[q - 1] : 0) / b) / (a + b) + ((e === 1 ? U[q + w] : 0) / e + (d === 1 ? U[q - w] : 0) / d) / (e + d) + hh) / (1 / (a * b) + 1 / (e * d)); U[q] += (v - U[q]) * om; if (U[q] < 0) U[q] = 0; }
    const GX = new Float32Array(n), GY = new Float32Array(n), slope = (p, a, b, tp, ta) => ((a - p) * tp / ta + (p - b) * ta / tp) / (step * (ta + tp)); for (const q of inside) { const a = T[q * 4], b = T[q * 4 + 1], e = T[q * 4 + 2], d = T[q * 4 + 3]; GX[q] = slope(U[q], a === 1 ? U[q + 1] : 0, b === 1 ? U[q - 1] : 0, b, a); GY[q] = slope(U[q], e === 1 ? U[q + w] : 0, d === 1 ? U[q - w] : 0, d, e); }
    /* where it sits on the paper: the origin is the middle of its lower edge */
    const X = (i) => (c.ox + c.x0 - pad + i * S + 0.5) / CELL - half[0], Y = (j) => (c.oy + c.y0 - pad + j * S + 0.5) / CELL - half[1]; let lx = 1e9, hx = -1e9, ly = 1e9, hy = -1e9; for (const q of inside) { const i = q % w, j = (q - i) / w; lx = Math.min(lx, X(i)); hx = Math.max(hx, X(i)); ly = Math.min(ly, Y(j)); hy = Math.max(hy, Y(j)); }
    const bx = (lx + hx) / 2, by = ly - step * 0.5, v = [], ix = [], node = new Int32Array(n).fill(-1), cut = new Map(), vert = (x, y, u, gx, gy) => (v.push(x - bx, y - by, u, gx, gy), v.length / 5 - 1);
    const at = (q) => { if (node[q] < 0) { const i = q % w, j = (q - i) / w; node[q] = vert(X(i), Y(j), U[q], GX[q], GY[q]); } return node[q]; }, edge = (a, b) => { if (F[a] <= 0) [a, b] = [b, a]; const key = a * 4 + dirs.indexOf(b - a); if (!cut.has(key)) { const f = F[a] / (F[a] - F[b]), i = a % w, j = (a - i) / w, i2 = b % w, j2 = (b - i2) / w; cut.set(key, vert(lerp(X(i), X(i2), f), lerp(Y(j), Y(j2), f), 0, GX[a], GY[a])); } return cut.get(key); };
    for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) { const q = j * w + i, k = [q, q + 1, q + w + 1, q + w], poly = []; for (let e = 0; e < 4; e++) { const a = k[e], b = k[(e + 1) & 3]; if (F[a] > 0) poly.push(at(a)); if ((F[a] > 0) !== (F[b] > 0)) poly.push(edge(a, b)); } for (let e = 2; e < poly.length; e++) ix.push(poly[0], poly[e - 1], poly[e]); }
    /* eyes where it is wide and high up, legs under its lowest parts */
    const HH = hy - ly + step, WW = hx - lx + step, big = Math.max(...inside.map((q) => U[q])); let eye = null, belly = null, best = -1, low = -1; for (const q of inside) { const i = q % w, j = (q - i) / w, x = X(i) - bx, y = Y(j) - by, k = y / HH, r = Math.sqrt(U[q]), s = r * (0.45 + smooth(0.3, 0.72, k) * (1 - 0.5 * smooth(0.8, 1, k))); if (s > best) { best = s; eye = { x, y, r }; } if (k < 0.5 && r * (1.2 - k) > low) { low = r * (1.2 - k); belly = { x, y, r }; } }
    const height = (x, y) => { const i = clamp((x + bx + half[0]) * CELL - 0.5 - (c.ox + c.x0 - pad), 0, (w - 1.01) * S) / S, j = clamp((y + by + half[1]) * CELL - 0.5 - (c.oy + c.y0 - pad), 0, (h - 1.01) * S) / S, a = Math.floor(i), b = Math.floor(j), q = b * w + a; return { u: lerp(lerp(U[q], U[q + 1], i - a), lerp(U[q + w], U[q + w + 1], i - a), j - b), f: lerp(lerp(F[q], F[q + 1], i - a), lerp(F[q + w], F[q + w + 1], i - a), j - b) }; };
    const cols = []; for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) if (F[j * w + i] > 0) { const y = Y(j) - by; if (y < HH * 0.34) cols.push([X(i) - bx, y]); break; }
    const four = WW > HH * 1.75, hips = (four ? [0.1, 0.34, 0.66, 0.9] : [0.2, 0.8]).map((k) => cols[Math.min(cols.length - 1, Math.floor(k * cols.length))].slice()); if (!four && hips[1][0] - hips[0][0] < 0.7) { const m = (hips[0][0] + hips[1][0]) / 2; hips[0][0] = m - 0.35; hips[1][0] = m + 0.35; for (const p of hips) { p[1] = Math.max(p[1], 0); while (height(p[0], p[1]).f <= 0 && p[1] < HH * 0.5) p[1] += 0.08; } }
    return { mesh: mesh(v, ix, [3, 2]), bx, by, H: HH, W: WW, eye, belly: belly || eye, thick: Math.sqrt(big), hips, height };
  }

  /* --- the toys */
  const toys = [];
  const skinOf = (b) => { const m = 0.25, w = b.W + 2 * m, h = b.H + 2 * m, t = target(gl, Math.ceil(w * TEXEL * 1.15), Math.ceil(h * TEXEL * 1.15), { format: 'rgba8' }), x = b.bx - w / 2, y = b.by - m; gl.disable(gl.BLEND); pass(gl, G.copy, { uT: paper, uBox: [(x + half[0]) / (2 * half[0]), (y + half[1]) / (2 * half[1]), w / (2 * half[0]) / t.w, h / (2 * half[1]) / t.h] }, t); gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return { t, box: [-w / 2, -m, w, h] }; };
  /** Take a shape off the paper and give it a body. */
  function wake(c, awake = false) {
    flush(); const b = cushion(c), skin = skinOf(b), hue = [...c.hues].map((v, i) => [i ? v : 0, i]).sort((p, q) => q[0] - p[0])[0][1] - 1, big = Math.max(b.W, b.H), size = big > 7.2 ? 7.2 / big : big < 1.6 ? Math.min(1.7, 1.6 / big) : 1;
    gl.bindFramebuffer(gl.FRAMEBUFFER, paper.fb); gl.viewport(0, 0, paper.w, paper.h); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); G.lift.use().set({ uHalf: half, uBirth: [b.bx, b.by], uK: 0.86 }); gl.bindVertexArray(b.mesh.vao); gl.drawElements(gl.TRIANGLES, b.mesh.n, gl.UNSIGNED_SHORT, 0); gl.disable(gl.BLEND);
    for (let j = c.y0 - 2; j <= c.y1 + 2; j++) for (let i = c.x0 - 2; i <= c.x1 + 2; i++) { let near = false; for (let q = -2; q <= 2 && !near; q++) for (let p = -2; p <= 2; p++) if (i + p >= 0 && i + p < c.W && j + q >= 0 && c.lab[(j + q) * c.W + i + p] === c.id) { near = true; break; } if (near) { const o = (j + c.oy) * grid.w + i + c.ox; if (o >= 0 && o < grid.ink.length) grid.ink[o] = grid.hue[o] = 0; } }
    const leg = clamp(0.15 * b.H + 0.38, 0.5, 1.15), fat = clamp(0.05 * b.W + 0.075, 0.13, 0.27), S = (v, stiffness, damping) => new Spring(v, { stiffness, damping }), up = awake ? 1 : 0;
    const t = { b, skin, ink: INK[Math.max(0, hue)], size, x: b.bx, y: b.by, z: 0, vx: 0, vy: 0, vz: 0, c: awake ? 9 : 0, up, q: S(up, 190, 0.40), lean: S(up * LEAN, 80, 0.52), eyes: S(up, 260, 0.42), yaw: S(0, 60, 0.8), roll: S(0, 150, 0.5), sq: S(1, 300, 0.30), wob: S(0, 170, 0.22), twist: S(0, 70, 0.6), leg, fat, lid: awake ? 1.2 : -0.42, blink: rand(1, 4), lk: [0, 0, 1], look: null, act: awake ? 'idle' : 'wake', till: rand(1, 3), goal: null, wide: Math.max(0.7, b.W * size * 0.46), feet: b.hips.map((p, i) => ({ g: S(up, 330, 0.38), x: b.bx + p[0], y: b.by, z: 0, k: -1, sx: 0, sy: 0, tx: 0, ty: 0, group: b.hips.length > 2 ? +(i === 1 || i === 2) : i })), M: new Float32Array(16), N: new Float32Array(9), popped: awake ? 9 : 0, voice: clamp(1500 / (big * 60 + 260), 0.8, 3.2) };
    t.yaw.set(0); toys.push(t); if (toys.length > (portrait ? 5 : MANY)) { const old = toys.find((o) => !o.leaving && o !== t); if (old) leave(old); } if (!awake) sound.noise({ d: 0.35, g: 0.05, f: 900, to: 2400, q: 1.2 }); return t;
  }
  /** What is left on the paper once something got up. */
  const tidy = () => { page.on = false; const { w, h, ink } = grid; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (ink[j * w + i]) { const x = i / CELL - half[0], y = j / CELL - half[1]; if (!page.on) Object.assign(page, { on: true, x0: x, x1: x, y0: y, y1: y, t: clock }); page.x0 = Math.min(page.x0, x); page.x1 = Math.max(page.x1, x); page.y1 = y; } };
  const leave = (t) => { t.leaving = true; t.act = 'walk'; t.goal = [(t.x < 0 ? -1 : 1) * (half[0] + 4), t.y]; t.pace = 7; };
  const free = (t) => { t.b.mesh.free(); t.skin.t.free(); toys.splice(toys.indexOf(t), 1); if (held.t === t) held.t = null; };
  const squeak = (t, up = 1, g = 0.09) => sound.tone({ f: 420 * t.voice * (up > 0 ? 1 : 1.5), to: 420 * t.voice * (up > 0 ? 1.7 : 0.8), type: 'sine', a: 0.01, d: 0.12, g, wet: 0.1, pan: clamp(t.x / 14, -0.8, 0.8) });
  const held = { t: null, X: 0, Y: 0 };
  /** Where a point of the body is in the room. */
  const world = (t, x, y, z) => { const M = t.M; return [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]]; };
  const bounce = (t, v) => { t.sq.v -= v; };

  /** Somewhere to walk to: the emptiest of a few random spots. */
  const stroll = (t) => { let best = null, far = -1; for (let i = 0; i < 7; i++) { const g = [rand(area.x0, area.x1), rand(area.y0, area.y1)]; let d = Math.min(Math.abs(g[0] - t.x), 5) * 0.5; for (const o of toys) if (o !== t) d = Math.min(d, Math.hypot((g[0] - o.x), (g[1] - o.y) * 0.8) - o.wide - t.wide); if (page.on && aside(t, g[0], g[1])) d -= 9; if (!best || d > far) { best = g; far = d; } } return best; };
  /** Which way to step aside, and how far, so that a drawing on the paper stays in view. */
  const aside = (t, x, y) => { const m = t.wide + 0.9; if (!page.on || y > page.y1 + 1.5 || y + 5 < page.y0) return null; const l = page.x0 - m, r = page.x1 + m + (portrait ? 0.6 : 2.4); if (x < l || x > r) return null; const u = page.y1 + 1.6, d = page.y0 - 5.2, up = portrait ? 5 : 1.5, ways = [[l - x, 0, l > area.x0 - 2], [r - x, 0, r < area.x1 + 2], [0, u - y, u < area.y1 + up], [0, d - y, d > area.y0 - 2]].map(([a, b, ok]) => [a, b, Math.abs(a) + Math.abs(b) + (ok ? 0 : 50)]); return ways.sort((p, q) => p[2] - q[2])[0]; };
  function live(t, dt, now) {
    const quiet = calm(), b = t.b; t.c += dt; let wx = 0, wy = 0;
    if (t.act === 'wake') { /* tremble, puff, get up, legs, eyes */
      const c = t.c * (CAP ? 1.25 : 1); if (c < 0.42) { t.q.x = 0.13 * (c / 0.42) ** 2 + 0.03 * Math.sin(c * 60) * c; t.q.to = t.q.x; t.shake = Math.sin(c * 88) * 0.035 * c / 0.42; } else { t.shake = 0; t.q.to = 1; if (t.popped < 1) { t.popped = 1; t.q.v = 3; for (const o of toys) if (o !== t && o.act !== 'wake' && !o.leaving) { o.joy = rand(0.12, 0.7); o.look = t; o.seen = now + 2.4; } sound.tone({ f: 130, to: 330, type: 'triangle', a: 0.01, d: 0.22, g: 0.16, wet: 0.15 }); } }
      if (c > 0.78) { t.lean.to = LEAN; if (t.popped < 2) { t.popped = 2; t.lean.v = 1.5; } } t.feet.forEach((f, i) => { if (c > 1.12 + i * 0.13) { f.g.to = 1; if (t.popped < 3 + i) { t.popped = 3 + i; t.vz = Math.max(t.vz, 1.6); sound.tone({ f: 300 + i * 90, to: 620 + i * 120, type: 'sine', a: 0.002, d: 0.07, g: 0.14 }); } } });
      if (c > 1.5) { t.eyes.to = 1; t.lid = damp(t.lid, 1.2, 14, dt); if (t.popped < 8) { t.popped = 8; squeak(t); } } if (c > 2.15) { t.act = 'idle'; t.till = 0.25; t.hop = true; t.blink = 0.9; }
    } else if (t.act === 'held') {
      const M = t.M, p = place(P.x, P.y, M[14] + M[2] * held.X + M[6] * held.Y), gx = p[0] - M[0] * held.X - M[4] * held.Y, gy = p[1] - M[1] * held.X - M[5] * held.Y, ox = t.x, oy = t.y; t.x = damp(t.x, gx, 18, dt); t.y = damp(t.y, gy, 18, dt); t.z = damp(t.z, 2.1, 12, dt); t.vx = lerp(t.vx, (t.x - ox) / dt, 0.25); t.vy = lerp(t.vy, (t.y - oy) / dt, 0.25); t.vz = 0; t.roll.to = clamp(-t.vx * 0.035, -0.7, 0.7); t.yaw.to = clamp(t.vx * 0.03, -0.5, 0.5);
    } else {
      t.till -= dt; if (t.joy > 0 && (t.joy -= dt) <= 0 && t.z === 0) { t.vz = rand(4, 6); bounce(t, 2); squeak(t, 1, 0.05); }
      if (t.act === 'idle' && (t.till < 0 || t.go)) { if (t.hop) { t.hop = false; t.vz = 5.2; bounce(t, 3); t.till = 0.9; squeak(t, 1, 0.06); } else if (quiet && !t.go) t.till = 2; else { t.act = 'walk'; t.pace = t.go?.[2] || rand(1.7, 2.8); t.goal = t.go || stroll(t); t.go = null; t.till = 9; } }
      if (t.act === 'walk') { const dx = t.goal[0] - t.x, dy = t.goal[1] - t.y, d = Math.hypot(dx, dy); if (d < 0.25 || t.till < 0 && !t.leaving) { t.act = 'idle'; t.till = CAP ? 99 : rand(0.8, 3.4); if (!quiet && rand() < 0.35) t.hop = true; } else { const v = t.pace * smooth(0, 1.2, d + 0.2); wx = dx / d * v; wy = dy / d * v; } if (t.leaving && Math.abs(t.x) > half[0] + 3) return free(t); }
      /* keep out of each other's way, and out of the drawing's */
      for (const o of toys) if (o !== t && o.act !== 'held') { const dx = t.x - o.x, dy = (t.y - o.y) * 1.7, d = Math.hypot(dx, dy) || 1, r = (t.wide + o.wide) * 0.70, ex = dx / (t.wide + o.wide + 0.7), ey = (t.y - o.y) / 5.5, e = Math.hypot(ex, ey) || 0.01;
        if (d < r && t.z < 1.5 && o.z < 1.5) { const k = (r - d) / d, hit = (o.vx - t.vx) * dx / d + (o.vy - t.vy) * dy / d; t.x += dx * k * (1 - Math.exp(-dt * 17.3)); t.y += dy * k * (1 - Math.exp(-dt * 7.7)); if (hit > 1.2 && now - (t.bump || 0) > 0.5 && o.act !== 'wake') { t.bump = o.bump = now; for (const [a, s] of [[t, 1], [o, -1]]) { a.vx += s * dx / d * 3.4; a.vy += s * dy / d * 1.4; a.vz = Math.max(a.vz, 2.6); a.wob.v += s * dx / d * 9; bounce(a, 4); if (!a.leaving && !CAP) { a.act = 'idle'; a.till = rand(0.5, 1.1); } } t.look = o; o.look = t; t.seen = o.seen = now + 1.1; sound.tone({ f: 210, to: 120, type: 'sine', d: 0.13, g: 0.2, wet: 0.1 }); squeak(t, 1, 0.05); } }
        if (e < 1 && !t.leaving) { const k = (1 - e) * (o.act === 'wake' ? 14 : t.act === 'walk' ? 1.4 : 5); wx += (Math.sign(ex) || 1) * k; wy += Math.sign(ey) * k * 0.25; } }
      const off = t.leaving ? null : aside(t, t.x, t.y); if (off) { wx = off[0] ? clamp(off[0] * 4, -9, 9) : wx * 0.3; wy = off[1] ? clamp(off[1] * 4, -9, 9) : wy * 0.3; if (t.act === 'walk' && aside(t, t.goal[0], t.goal[1])) { t.act = 'idle'; t.till = rand(1, 3); } }
      const ground = t.z <= 0.001, k = 1 - Math.exp(-dt * (ground ? 9 : 0.6)); t.vx += (wx - t.vx) * k; t.vy += (wy - t.vy) * k; t.vz -= 26 * dt; t.x += t.vx * dt; t.y += t.vy * dt; t.z += t.vz * dt;
      if (t.z <= 0) { if (t.vz < -2.2) { bounce(t, -t.vz * 0.95); t.wob.v += t.vx * 0.5; sound.noise({ d: 0.09, g: Math.min(0.16, -t.vz * 0.014), type: 'lowpass', f: 420, to: 120 }); if (-t.vz > 7) { t.vz *= -0.28; t.act = 'idle'; t.till = 0.7; } else t.vz = 0; } else t.vz = Math.max(t.vz, 0); t.z = 0; }
      if (!t.leaving && !CAP) { const m = 0.6; if (t.x < area.x0 - m) t.vx += 12 * dt; if (t.x > area.x1 + m) t.vx -= 12 * dt; if (t.y < area.y0 - m) t.vy += 12 * dt; if (t.y > area.y1 + m && !off) t.vy -= 12 * dt; }
      const v = Math.hypot(t.vx, t.vy), aim = v > 0.7 ? clamp(Math.atan2(t.vx, Math.abs(t.vy) * 0.6 + 0.5), -0.78, 0.78) * smooth(0.5, 1.6, v) : t.eyeAt ? clamp(Math.atan2(t.eyeAt[0] - t.x, 6), -0.5, 0.5) : 0; t.yaw.to = aim;
    }
    /* feet: each one stands still until it is left behind, then takes a step */
    const cy = Math.cos(t.yaw.x), sy = Math.sin(t.yaw.x), g = t.size, speed = Math.hypot(t.vx, t.vy), grown = t.feet.reduce((a, f) => a + f.g.step(dt), 0) / t.feet.length, dur = clamp(0.30 - speed * 0.022, 0.13, 0.30), air = t.act === 'held' || t.z > 0.25; let busy = -1, lift = 0, sway2 = 0; t.feet.forEach((f) => { if (f.k >= 0) busy = f.group; });
    t.feet.forEach((f, i) => { const hx = b.hips[i][0] * g * 0.95, rx = t.x + cy * hx, ry = t.y + sy * hx * 0.9 - 0.05; if (air) { f.k = -1; f.air = true; const kick = t.act === 'held' && !quiet ? Math.sin(now * 13 + i * 2.6) * 0.28 : 0; f.x = damp(f.x, rx - t.vx * 0.05, 20, dt); f.y = damp(f.y, ry - 0.25 + kick - t.vy * 0.04, 20, dt); f.z = Math.max(0, t.z - 0.1 + Math.abs(kick) * 0.4); return; }
      if (f.air || t.act === 'wake') { f.air = false; f.x = rx; f.y = ry; f.z = 0; f.k = -1; return; }
      const nx = rx + t.vx * dur * 1.05, ny = ry + t.vy * dur * 1.05; if (f.k < 0) { f.z = 0; if (Math.hypot(nx - f.x, ny - f.y) > 0.16 + speed * 0.035 && (busy < 0 || busy === f.group)) { f.k = 0; f.sx = f.x; f.sy = f.y; busy = f.group; } }
      if (f.k >= 0) { f.k += dt / dur; const e = clamp(f.k), s = e * e * (3 - 2 * e); f.x = lerp(f.sx, nx, s); f.y = lerp(f.sy, ny, s); f.z = Math.sin(e * Math.PI) * 0.34 * g; lift = Math.max(lift, Math.sin(e * Math.PI)); sway2 += Math.sin(e * Math.PI) * Math.sign(b.hips[i][0] || 1); if (f.k >= 1) { f.k = -1; f.z = 0; sound.noise({ d: 0.03, g: 0.018, f: 1700, q: 1.5, pan: clamp(t.x / 14, -0.8, 0.8) }); } } });
    if (t.act !== 'held') { t.roll.to = sway2 * 0.11 * (t.feet.length > 2 ? 0.4 : 1) - clamp(t.vx * 0.012, -0.1, 0.1); }
    t.wob.to = clamp(-(t.vx - (t.ovx || 0)) / dt * 0.004, -0.6, 0.6); t.ovx = t.vx;
    /* looking around */
    const target = t.look && now < t.seen ? [t.look.x, t.look.y - 0.6, 2.5] : pen.on || (P.user && P.inside && P.idle < 5) || t.act === 'held' ? [tool.x, tool.y, t.act === 'held' ? 4 : 1.5] : t.act === 'walk' ? [t.x + t.vx * 2.4, t.y + t.vy - 6, 4] : t.gaze || null; if (!target && !quiet && rand() < dt * 0.5) t.gaze = [t.x + rand(-7, 7), t.y - rand(5, 10), rand(1, 7)]; if (t.gaze && rand() < dt * 0.5) t.gaze = null; t.eyeAt = target;
    t.blink -= dt; if (t.act !== 'wake') { const shut = t.blink < 0.13; if (t.blink < 0) t.blink = rand() < 0.2 ? 0.28 : rand(1.6, 5); t.lid = damp(t.lid, shut ? -0.42 : t.act === 'held' ? 1.3 : 1.02, 38, dt); }
    /* put the body where all that says */
    const q = t.q.step(dt), lean = t.lean.step(dt), roll = t.roll.step(dt), yaw = t.yaw.step(dt), sq = clamp(t.sq.step(dt), 0.55, 1.5), idle = quiet ? 0 : Math.sin(now * 2.3 + b.bx) * 0.012; t.wob.step(dt); t.twist.to = clamp(t.yaw.to - yaw, -0.5, 0.5); t.twist.step(dt); t.eyes.step(dt); const rise = smooth(0, LEAN, lean), s = lerp(1, t.size, rise), H = t.leg * grown * g, tall = sq + idle, fatter = 1 / Math.sqrt(clamp(tall, 0.5, 1.6));
    const cl = Math.cos(lean), sl = Math.sin(lean), ya = yaw * rise, c1 = Math.cos(ya), s1 = Math.sin(ya), cr = Math.cos(roll), sr = Math.sin(roll), X0 = [c1, sl * s1, -cl * s1], Y0 = [0, cl, sl], Z0 = [s1, -sl * c1, cl * c1], sx = s * fatter, syy = s * tall, back = b.thick * 0.36 * q * cl + 0.012, M = t.M; const pz = t.z + H + back + lift * 0.10 * g, N = t.N;
    for (let i = 0; i < 3; i++) { const x = X0[i] * cr + Y0[i] * sr, y = Y0[i] * cr - X0[i] * sr; M[i] = x * sx; M[4 + i] = y * syy; M[8 + i] = Z0[i] * sx; N[i] = x / sx; N[3 + i] = y / syy; N[6 + i] = Z0[i] / sx; } M[12] = t.x + (t.shake || 0); M[13] = t.y; M[14] = pz; M[15] = 1; t.h = H; t.s = s;
  }

  /* --- the crayon that does the drawing */
  const tool = { x: 0, y: 0, z: 6, D: [0.6, -0.3, 0.6], hue: 0, show: 0, lx: 0, ly: 0, spin: 0, M: new Float32Array(16) };
  const aimTool = (dt, x, y, z, show) => { const vx = (x - tool.x) / dt, vy = (y - tool.y) / dt; tool.x = x; tool.y = y; tool.z = damp(tool.z, z, 22, dt); tool.show = damp(tool.show, show, pen.on && !P.auto ? 40 : 13, dt); tool.lx = damp(tool.lx, clamp(vx * 0.010, -0.3, 0.3), 12, dt); tool.ly = damp(tool.ly, clamp(vy * 0.010, -0.3, 0.3), 12, dt); tool.spin += Math.hypot(vx, vy) * dt * 0.02;
    const far = (1 - tool.show) * 16, D = unit([0.66 + tool.lx, -0.34 + tool.ly, 0.62]), X = unit(cross(tool.D = D, [0.2, 0.9, 0.3])), Y = cross(D, X), roll = Math.atan2(dot(cam.z, Y), dot(cam.z, X)) + Math.PI + Math.sin(tool.spin) * 0.4, c = Math.cos(roll), s = Math.sin(roll), M = tool.M; for (let i = 0; i < 3; i++) { M[i] = X[i] * c + Y[i] * s; M[4 + i] = Y[i] * c - X[i] * s; M[8 + i] = D[i]; M[12 + i] = [x, y, tool.z][i] + D[i] * far + [0.35, -0.6, 0][i] * far; } M[15] = 1; };

  /* --- the box of crayons */
  let script = null, turn = 0; const ORDER = ['star', 'heart', 'fish', 'shroom', 'cat', 'rocket'];
  let onPaper = true; addEventListener('pointermove', (e) => { onPaper = e.target === stage.canvas || pen.on; }, { passive: true });
  let hue = 1; const small = (c, i) => `<svg viewBox="0 0 40 132" aria-hidden="true"><path d="M12.500 27L17 4.500Q20 .5 23 4.500L27.500 27Z" fill="${c}"/><path d="M8 33Q8 27 13 27H27Q32 27 32 33V132H8Z" fill="${c}"/><path d="M6.500 43H33.500V132H6.500Z" fill="${c}"/><path d="M6.500 43H33.500V132H6.500Z" fill="#000" opacity=".07"/><g fill="none" stroke="#17120f" stroke-width="2.200" opacity=".88"><path d="M6.500 50.500H33.500" stroke-width="4"/><path d="M6.500 58q2.250-3.500 4.500 0t4.500 0t4.500 0t4.500 0t4.500 0t4.500 0"/></g><g fill="#17120f" opacity=".88" transform="translate(27.500 68) rotate(90) scale(.148)">${wordPaths('RAY').items.map((g) => `<path transform="translate(${g.x} 0)" d="${g.d}"/>`).join('')}</g><path d="M6.500 43H33.500V132H6.500ZM8 33Q8 27 13 27H27Q32 27 32 33V43H8ZM12.500 27L17 4.500Q20 .5 23 4.500L27.500 27Z" fill="url(#round${i})"/><defs><linearGradient id="round${i}"><stop offset="0" stop-color="#000" stop-opacity=".20"/><stop offset=".26" stop-color="#fff" stop-opacity=".34"/><stop offset=".48" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".34"/></linearGradient></defs></svg>`;
  const pick = (i, by) => { hue = i; box.forEach((b, k) => b.setAttribute('aria-pressed', k === i)); if (by) sound.noise({ d: 0.06, g: 0.08, f: 2600, q: 0.8 }); };
  const box = CRAYONS.map(([name, c], i) => el('button', { type: 'button', className: 'wax', 'aria-label': name + ' crayon', title: name, html: small(c, i), onclick: () => pick(i, true) }));
  const wakeAll = () => { flush(); const found = shapes(true); found.forEach((c) => wake(c)); wakeAt = 0; tidy(); if (!found.length) toys.forEach((t) => { if (t.act !== 'held' && t.act !== 'wake') { t.vz = 5; bounce(t, 3); } }); };
  let wiping = 0; const clear = () => { wiping = 1; grid.ink.fill(0); grid.hue.fill(0); page.on = false; wakeAt = 0; if (pen.on) penUp(); script = null; toys.forEach((t) => leave(t)); sound.noise({ d: 0.5, g: 0.1, f: 900, to: 3200, q: 0.5 }); };
  ui.className = 'wax-dock'; const help = (what) => { if (script) return; if (pen.on) penUp(); script = compose(...(typeof what === 'string' ? [what, 0.4, -2.9, 1.06] : pickFigure()), 1.1); script.asked = true; };
  ui.append(el('div', { className: 'waxes', role: 'group', 'aria-label': 'Crayons' }, box), el('div', { className: 'dock' }, el('button', { type: 'button', className: 'chip', onclick: help }, 'Draw for me'), el('button', { type: 'button', className: 'chip', onclick: wakeAll }, 'Wake it up'), el('button', { type: 'button', className: 'chip', onclick: clear }, 'New sheet')));
  addEventListener('keydown', (e) => { if (e.target.closest('input,textarea') || e.metaKey || e.ctrlKey || e.altKey) return; const k = +e.key; if (k >= 1 && k <= 8) pick(k - 1, true); });

  /* --- size */
  let made = false, lit = null; const swatches = () => { if (stage.w <= 1180) return; box.forEach((it, i) => { const r = it.getBoundingClientRect(); if (!r.width) return; const p = place(r.left + r.width / 2, it.parentElement.getBoundingClientRect().top + 14), z = [[-0.42, -0.2], [0.02, 0.34], [-0.12, -0.26], [0.3, 0.3], [0.2, -0.22], [0.46, 0.22]], [[a, b]] = z; penDown(p[0] + a, p[1] + b, i); for (const [x, y] of z) penTo(p[0] + x + rand(-0.05, 0.05), p[1] + y * rand(0.8, 1.2), 0.9, false); penUp(); }); flush(); };
  stage.onResize((w, h) => { const a = w / h, was = portrait; portrait = a < 0.85; const short = portrait && !CAP ? clamp((700 - h) / 147) : 0 /* on a short phone the buttons reach into the picture: it moves down and steps back a little */, V = (portrait ? 16.5 / a * (1 + short * 0.1) : Math.max(21.25, 34 / a)) * (CAP ? (FAR ? 1.08 : 0.80) : 1); dist = V / 2 / Math.tan(FOV / 2); mid = portrait ? [0, FAR ? -0.7 : short * 62 / h * V, 0] : [0, CAP ? 1.7 : w <= 540 && h <= 480 ? 2 : 0.6, 0];   /* half a phone: the crayons hang in the picture, so it moves down */ sway = [0, 0]; const on = pen.on; pen.on = false; camera(1 / 60); pen.on = on;
    const c = [place(0, 0), place(w, 0), place(0, h), place(w, h)], need = [Math.max(...c.map((p) => Math.abs(p[0]))) + 0.6, Math.max(...c.map((p) => Math.abs(p[1]))) + 0.6];
    if (!made || was !== portrait || need[0] > half[0] + 0.01 || need[1] > half[1] + 0.01) { const old = paper, oh = half; half = made && was === portrait ? [Math.max(need[0], half[0]), Math.max(need[1], half[1])] : need; const k = Math.min(TEXEL, 4000 / (2 * Math.max(...half))); paper = target(gl, Math.round(half[0] * 2 * k), Math.round(half[1] * 2 * k)); grid.w = Math.ceil(half[0] * 2 * CELL); grid.h = Math.ceil(half[1] * 2 * CELL); grid.ink = new Uint8Array(grid.w * grid.h); grid.hue = new Uint8Array(grid.w * grid.h); if (old && was === portrait) { gl.disable(gl.BLEND); gl.enable(gl.SCISSOR_TEST); const sx = Math.round(paper.w * oh[0] / half[0]), sy = Math.round(paper.h * oh[1] / half[1]), x = Math.round((paper.w - sx) / 2), y = Math.round((paper.h - sy) / 2); gl.scissor(x, y, sx, sy); pass(gl, G.copy, { uT: old, uBox: [0.5 - half[0] / oh[0] / 2, 0.5 - half[1] / oh[1] / 2, half[0] / oh[0] / paper.w, half[1] / oh[1] / paper.h] }, paper); gl.disable(gl.SCISSOR_TEST); } if (old) old.free(); if (lit) lit.free(); const m = Math.min(26, 1300 / (2 * Math.max(...half))); lit = target(gl, Math.round(half[0] * 2 * m), Math.round(half[1] * 2 * m)); }
    const s = (x, y) => place(x * w, y * h), top = w <= 1180, A = portrait ? [s(0.14, 0.66), s(0.86, 0.45)] : [s(top && h < 520 ? 0.38 : 0.10, top ? 0.72 : 0.66), s(0.90, top && !CAP ? 0.5 : CAP ? 0.36 : 0.41)]; area = { x0: A[0][0], x1: A[1][0], y0: A[0][1], y1: A[1][1] };
    const W = Math.max(half[0], half[1]) + 2, HH = W; LVP = mul(ortho(W, HH, 5, 75), look(L.map((v) => v * 40), [0, 0, 0])); ls = [1 / (2 * W), 1 / (2 * HH)]; made = true; if (w > 1180) { ui.style.translate = ''; const c = box[0].getBoundingClientRect(); ui.style.translate = ((w * 11.5 / 32 - c.left - c.width / 2) % 42) - 21 + 'px'; } else ui.style.translate = ''; });

  /* --- the autopilot draws: figures as strokes, at the speed of a sure hand */
  
  /** Which figure comes next, and where there is room for it. */
  const pickFigure = () => { const name = ORDER[turn++ % ORDER.length], k = portrait ? 0.95 : 1.06; if (CAP) return ['star', 0.4, -2.9, 1.06]; let best = 0, far = -1; for (let i = 0; i < 9; i++) { const x = lerp(area.x0 + 2, area.x1 - 2, i / 8); let d = 6 - Math.abs(x) * 0.3; for (const o of toys) d = Math.min(d, Math.abs(o.x - x) - o.wide + (Math.abs(o.y - area.y0) > 6 ? 3 : 0)); if (d > far) { far = d; best = x; } } return [name, best, portrait ? area.y0 + rand(0, 2) : area.y0 + rand(0, 1), k]; };
  const compose = (name, x, y, k, fast) => ({ strokes: FIGURES[name]().map(([h, pts]) => [h, pts.map(([a, b]) => [x + a * k, y + b * k])]), i: 0, j: 0, wait: 0, fast, x: tool.x, y: tool.y });
  const perform = (s, dt) => { /* returns true when the drawing is finished */
    if (s.i >= s.strokes.length) return true; if (!s.i && !pen.on && tool.show < 0.985) { [s.x, s.y] = s.strokes[0][1][0]; return false; } const [h, pts] = s.strokes[s.i]; if (!pen.on) { const d = Math.hypot(pts[0][0] - s.x, pts[0][1] - s.y), go = 34 * s.fast * dt + d * 0.10; if (hue !== h) pick(h); if (d > go) { s.x += (pts[0][0] - s.x) / d * go; s.y += (pts[0][1] - s.y) / d * go; return false; } penDown(pts[0][0], pts[0][1], h); s.j = 1; }
    let left = (s.i ? 34 : 21) * s.fast * dt; while (left > 0 && s.j < pts.length) { const [x, y] = pts[s.j], d = Math.hypot(x - pen.x, y - pen.y); if (d <= left) { penTo(x, y); left -= d; s.j++; } else { penTo(pen.x + (x - pen.x) * left / d, pen.y + (y - pen.y) * left / d); left = 0; } } s.x = pen.x; s.y = pen.y; if (s.j >= pts.length) { penUp(); s.i++; } return s.i >= s.strokes.length; };
  const alive = (name, x, y, k = 1) => { sketch(name, x, y, k); const c = shapes(true)[0]; return c ? wake(c, true) : null; };
  stage.auto = () => { if (calm()) return {}; const p = VP ? project(tool.x, tool.y, 0) : [0, 0]; return { x: p[0], y: p[1], down: pen.on }; };

  camera(1 / 60);
  const cast = portrait ? [alive('cat', -3.6, 3.4, 0.92), alive('rocket', 4.0, 1.2, 0.9)] : [alive('cat', CAP ? -8 : -9, -0.9, 1.05), alive('rocket', 7.7, 2.2, 1)]; grid.ink.fill(0); grid.hue.fill(0); page.on = false; if (CAP) { const s = alive('star', 0.4, -2.9, 1.06); s.x = 6.3; s.feet.forEach((f) => { f.x += 5.9; }); s.act = 'walk'; s.goal = [40, -3.6]; s.pace = 4.6; s.leaving = true; cast.forEach((o) => { o.till = 99; }); cast.push(s); page.on = false; } swatches();
  /* what the others do in the short film for the front page: they come to look, and go back to where they were */
  const cues = CAP ? [[1.5, 0, -6.3, -1.4, 3], [1.75, 1, 6.0, 1.7, 3], [4.6, 0, -8.0, -0.9, 3], [4.75, 1, 7.7, 2.2, 3]] : [];
  const REACH = [1.5, 3.2, 5, 6.4]; let idle = 0, next = CAP ? 0.95 : 1.4, drawn = null, ink = 0; const bed = sound.bed({ type: 'bandpass', f: 2300, q: 0.7 }), limb = (t, i, prog, extra) => { const f = t.feet[i], g = t.size, r = t.fat * g * clamp(f.g.x, 0, 1.3), h = world(t, t.b.hips[i][0], t.b.hips[i][1] + 0.18, 0), foot = [f.x, f.y, f.z + r * 0.8], k = f.g.x; const e = [lerp(h[0], foot[0], k), lerp(h[1], foot[1], k), lerp(h[2], foot[2], k)], m = [(h[0] + e[0]) / 2 + 0.05, (h[1] + e[1]) / 2 - 0.16 - f.z * 0.4, (h[2] + e[2]) / 2 + f.z * 0.12]; prog.use().set({ ...extra, uA: h, uB: m, uC: e, uR: [r * 1.02, r * 0.88], uInk: t.ink }); gl.bindVertexArray(tube.vao); gl.drawElements(gl.TRIANGLES, tube.n, gl.UNSIGNED_SHORT, 0); return { e, r }; };
  const BM = new Float32Array(16), shoe = (t, i, p, prog, extra) => { const { e, r } = p, a = t.yaw.x * 0.9, c = Math.cos(a), s = Math.sin(a), tip = clamp(t.feet[i].z * 0.8, 0, 0.5), w = r * 1.65, l = r * 2.55, h = r * 1.12; BM.set([c * w, s * w, 0, 0, -s * l, c * l, tip * l, 0, 0, 0, h, 0, e[0] + s * r * 0.8, e[1] - c * r * 0.8, Math.max(e[2] - r * 0.1, h * 0.72), 1]); prog.use().set({ ...extra, uM: BM, uInk: t.ink }); gl.bindVertexArray(blob.vao); gl.drawElements(gl.TRIANGLES, blob.n, gl.UNSIGNED_SHORT, 0); };
  const eyes = (t, prog, extra) => { const { x, y, r } = t.b.eye, k = clamp(t.eyes.x, 0, 1.3), e = clamp(r * 0.40, 0.29, 0.76), R = clamp(r * 0.31, 0.27, 0.62) * k; if (k < 0.02) return; for (const s of [-1, 1]) { const z = 0.62 * t.q.x * Math.sqrt(Math.max(t.b.height(x + s * e, y).u, 0.02)), p = [x + s * e, y, z + R * 0.18]; const h = p[1] / t.b.H, a = t.twist.x * h, X = Math.cos(a) * p[0] - Math.sin(a) * p[2] + t.wob.x * h * h, Z = Math.sin(a) * p[0] + Math.cos(a) * p[2], M = t.M, w = world(t, X, p[1], Z); for (let c = 0; c < 3; c++) for (let j = 0; j < 3; j++) BM[c * 4 + j] = M[c * 4 + j] * R * (c === 1 ? 1.08 : 1); BM[3] = BM[7] = BM[11] = 0; BM[12] = w[0]; BM[13] = w[1]; BM[14] = w[2]; BM[15] = 1;
      let d = [0, 0, 1]; if (t.eyeAt) { const v = unit(sub(t.eyeAt, w)); d = [0, 1, 2].map((c) => (M[c * 4] * v[0] + M[c * 4 + 1] * v[1] + M[c * 4 + 2] * v[2]) / Math.hypot(M[c * 4], M[c * 4 + 1], M[c * 4 + 2])); d[2] = Math.max(d[2], 0.2); const l = Math.hypot(d[0], d[1]), m = Math.min(l, 0.52 * Math.max(d[2], 0.8)); if (l > 1e-4) { d[0] *= m / l; d[1] *= m / l; } d = unit([d[0], d[1], Math.max(d[2], 0.8)]); } if (s < 0) t.lk = t.lk.map((v, i) => lerp(v, d[i], 0.16)); prog.use().set({ ...extra, uM: BM, uInk: t.ink, uLook: t.lk, uLid: t.lid }); gl.bindVertexArray(blob.vao); gl.drawElements(gl.TRIANGLES, blob.n, gl.UNSIGNED_SHORT, 0); } };
  const balls = new Float32Array(160), tints = new Float32Array(120);
  const body = (t, prog, extra) => { prog.use().set({ ...extra, uM: t.M, uN: t.N, uPuff: [Math.max(t.q.x, 0.004), 0.62, 0.36, t.b.H], uJelly: [t.wob.x, t.twist.x, 0, 0], uSkin: t.skin.t, uBox: t.skin.box, uBirth: [t.b.bx, t.b.by] }); gl.bindVertexArray(t.b.mesh.vao); gl.drawElementsInstanced(gl.TRIANGLES, t.b.mesh.n, gl.UNSIGNED_SHORT, 0, 2); };
  const under = (x, y, any) => { let best = null; for (const t of toys) { if ((t.act === 'wake' && !(any && t.c > 0.6)) || (t.leaving && !any)) continue; /* the pointer's ray against the plane the drawing stands in */ const M = t.M, n = [M[8], M[9], M[10]], o = cam.e, k = Math.tan(FOV / 2), sx = (x / stage.w * 2 - 1) * k * stage.w / stage.h, sy = (1 - y / stage.h * 2) * k, d = [0, 1, 2].map((i) => cam.x[i] * sx + cam.y[i] * sy - cam.z[i]), s = dot(sub([M[12], M[13], M[14]], o), n) / dot(d, n), p = [0, 1, 2].map((i) => o[i] + d[i] * s - [M[12], M[13], M[14]][i]), X = dot(p, [M[0], M[1], M[2]]) / (M[0] ** 2 + M[1] ** 2 + M[2] ** 2), Y = dot(p, [M[4], M[5], M[6]]) / (M[4] ** 2 + M[5] ** 2 + M[6] ** 2); const hit = X > -t.b.W / 2 && X < t.b.W / 2 && Y > -t.leg && Y < t.b.H && (Y < 0 ? Math.abs(X) < t.b.W * 0.4 : t.b.height(X, Y).f > -0.33); if (hit && (!best || t.y < best.y)) { best = t; t.hx = X; t.hy = Y; } } return best; };

  stage.run((dt, t) => {
    clock = t; camera(dt); while (cues.length && t > cues[0][0]) { const [, i, x, y, v] = cues.shift(), o = cast[i]; if (o) { o.go = [x, y, v]; o.act = 'idle'; } } if (script?.asked && P.user && P.pressed) { if (pen.on) penUp(); script = null; } const user = P.user && !P.auto && !script?.asked; let over = null;
    if (page.fresh) { page.fresh = false; if (!CAP) for (const o of toys) if (!o.leaving && o.act !== 'held' && o.act !== 'wake') { const s = o.x < page.x0 ? -1 : 1, edge = s < 0 ? page.x0 : page.x1 + 2.5; if (Math.abs(o.x - edge) > 6) { o.go = [clamp(edge + s * (o.wide + rand(3, 5)), area.x0, area.x1), clamp(page.y0 - rand(0, 2), area.y0, area.y1), 3.2]; o.act = 'idle'; } } }
    /* your hand */
    if (user) {
      const q = place(P.x, P.y), touch = P.type !== 'mouse'; if (script && !script.asked) { if (pen.on) penUp(); script = null; } over = !pen.on && !held.t ? under(P.x, P.y) : null; const busy = over || held.t || (!pen.on && under(P.x, P.y, true)), high = busy || (!pen.on && REACH.some((k) => { const c = project(tool.x + tool.D[0] * k, tool.y + tool.D[1] * k, tool.z + tool.D[2] * k); return under(c[0], c[1], true); }));
      if (P.pressed) { if (over) { held.t = over; held.X = clamp(over.hx, -over.b.W / 2, over.b.W / 2); held.Y = clamp(over.hy, 0, over.b.H); over.act = 'held'; squeak(over); over.sq.v += 5; } else { penDown(q[0], q[1], hue); penTo(q[0] + 0.05, q[1] + 0.02); } }
      else if (pen.on && P.down) { /* round off the corners between two readings of the pointer */ const mx = (pen.mx + q[0]) / 2, my = (pen.my + q[1]) / 2, ax = pen.x, ay = pen.y, l = Math.hypot(mx - ax, my - ay); if (l > 0.015) { const n = clamp(Math.ceil(l / 0.18), 1, 14), press = clamp(1.18 - Math.hypot(P.vx, P.vy) / 5200, 0.62, 1.12); for (let i = 1; i <= n; i++) { const f = i / n, a = (1 - f) ** 2, b = 2 * f * (1 - f), c = f * f; penTo(ax * a + pen.mx * b + mx * c, ay * a + pen.my * b + my * c, press); } } pen.mx = q[0]; pen.my = q[1]; }
      if (pen.on && !P.down) { penTo(q[0], q[1]); penUp(); wakeAt = shapes(false).length ? t + (toys.length < 3 ? 1.1 : 1.6) : 0; }
      if (held.t && !P.down) { const h = held.t; held.t = null; h.act = 'idle'; h.till = 0.9; h.vx = clamp(h.vx, -26, 26); h.vy = clamp(h.vy, -20, 20); h.vz = 1.5; if (Math.hypot(h.vx, h.vy) > 17) h.flung = true; squeak(h, -1); }
      if (wakeAt && t > wakeAt) { wakeAt = 0; flush(); shapes(false).forEach((c) => wake(c)); tidy(); hint('Pick it up. Then draw it a friend.'); }
      const at = pen.on ? q : place(P.x, P.y, tool.z); aimTool(dt, at[0], at[1], pen.on ? 0 : high ? 5 : 0.75, (touch ? pen.on : P.inside && onPaper && !busy) ? 1 : 0); idle = 0; next = t + 1.2; tool.hue = hue;
    } else { /* the autopilot's */
      if (held.t) { held.t.act = 'idle'; held.t = null; } if (!script && !calm() && t > next && toys.length <= MANY) { script = compose(...pickFigure(), CAP ? 1.45 : 0.85); }
      if (script) { if (perform(script, dt)) { const c = shapes(false).length ? shapes(false) : shapes(true); c.slice(0, 1).forEach((q) => { drawn = wake(q); drawn.go = CAP ? [40, -3.6, 4.6] : null; }); grid.ink.fill(0); grid.hue.fill(0); page.on = false; script = null; next = CAP ? 1e9 : t + 11; } if (script) aimTool(dt, script.x, script.y, pen.on ? 0 : 0.8, 1); tool.hue = pen.on ? pen.hue : hue; } else aimTool(dt, tool.x, tool.y, 1.6, 0);
    }
    if (wiping > 0) { wiping -= dt * 2.4; flush(); gl.bindFramebuffer(gl.FRAMEBUFFER, paper.fb); gl.viewport(0, 0, paper.w, paper.h); gl.enable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); G.lift.use().set({ uHalf: [1, 1], uBirth: [0, 0], uK: 1 - Math.exp(-dt * 11) }); gl.bindVertexArray(null); const full = tooth; pass(gl, G.fade ||= new Program(gl, LIFT), { uK: 1 - Math.exp(-dt * 11) }, paper); gl.disable(gl.BLEND); if (wiping <= 0 && full) swatches(); }
    ink = damp(ink, pen.on ? clamp(Math.hypot(P.vx, P.vy) / 1500, P.auto ? 0.7 : 0, 1) : 0, 25, dt); bed.level(ink * 0.10); bed.freq(1700 + ink * 1300); flush();
    for (const o of [...toys]) live(o, dt, t); for (const o of [...toys]) if (o.flung && (Math.abs(o.x) > half[0] + 3 || Math.abs(o.y) > half[1] + 6)) free(o);

    /* round things that hide the sky */
    let nb = 0; for (const o of toys) { const s = o.s, up = smooth(0.1, LEAN, o.lean.x), k = 0.62; for (const [q, r] of [[o.b.eye, 0.78], [o.b.belly, 0.80]]) { const w = world(o, q.x, q.y, 0), R = q.r * s * r; balls.set([w[0], w[1], Math.max(w[2], R * 0.9), up > 0.05 ? R * up : 0.001], nb * 4); tints.set(o.ink.map((v) => v * k), nb * 3); nb++; } for (let i = 0; i < 2; i++) { const f = o.feet[i ? o.feet.length - 1 : 0]; balls.set([f.x, f.y - 0.12, f.z + 0.16, o.fat * o.size * 1.9 * clamp(f.g.x, 0.01, 1)], nb * 4); tints.set(o.ink.map((v) => v * 0.4), nb * 3); nb++; } } if (tool.show > 0.05 && nb < 38) { balls.set([tool.x + 0.35, tool.y - 0.28, tool.z + 0.62, 0.36 * tool.show], nb * 4); tints.set(INK[tool.hue].map((v) => v * 0.6), nb * 3); nb++; }

    /* the lamp's view */
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.bindFramebuffer(gl.FRAMEBUFFER, sfb); gl.viewport(0, 0, SM, SM); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); const sh = { uVP: LVP }; for (const o of toys) { body(o, G.toyS, sh); if (o.feet[0].g.x > 0.02) o.feet.forEach((f, i) => { const p = limb(o, i, G.limbS, sh); shoe(o, i, p, G.blobS, sh); }); eyes(o, G.blobS, sh); } if (tool.show > 0.02) { G.toolS.use().set({ ...sh, uM: tool.M }); gl.bindVertexArray(stick.vao); gl.drawElements(gl.TRIANGLES, stick.n, gl.UNSIGNED_SHORT, 0); } gl.disable(gl.POLYGON_OFFSET_FILL);

    /* the room */
    gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, depth); const light = { uVP: VP, uShadow: { target: gl.TEXTURE_2D, tex: depth }, uDepth: { tex: depth }, uTooth: tooth, uLVP: LVP, uLs: ls, uEye: cam.e, uBall: balls, uTint: tints, uBalls: nb, uSelf: -1, uTaps: stage.scale < 0.8 ? 8 : 16, uPool: [mid[0] - 3, mid[1] + 1.5, portrait ? 26 : 25] };
    const part = stage.scale < 0.8 ? 0.7 : 1; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, lit.fb); gl.viewport(0, 0, Math.round(lit.w * part), Math.round(lit.h * part)); G.pool.use().set({ ...light, uHalf: half, uSize: [lit.w * part, lit.h * part], uTaps: part < 1 ? 16 : 32 }); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); gl.clearColor(0.9, 0.88, 0.82, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    toys.forEach((o, k) => { const e = { ...light, uSelf: k }; body(o, G.toy, e); if (o.feet[0].g.x > 0.02) o.feet.forEach((f, i) => { const p = limb(o, i, G.limb, e); shoe(o, i, p, G.foot, e); }); eyes(o, G.eye, e); });
    if (tool.show > 0.02) { G.tool.use().set({ ...light, uSelf: 99, uM: tool.M, uInk: INK[tool.hue], uPrint: print }); gl.bindVertexArray(stick.vao); gl.drawElements(gl.TRIANGLES, stick.n, gl.UNSIGNED_SHORT, 0); }
    G.sheet.use().set({ ...light, uWax: paper, uLit: lit, uPart: part, uHalf: half }); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3);
    stage.canvas.style.cursor = held.t ? 'grabbing' : over ? 'grab' : 'crosshair';
  });
  window.__ready = true; window.__room = { toys, shapes, pen, page, tool, project, area, get script() { return script; }, help, trace: () => toys.map((o) => [o.act, o.x.toFixed(1), o.y.toFixed(1), o.z.toFixed(1), o.b.W.toFixed(1), o.b.H.toFixed(1)].join(' ')).join(' | ') };
});
