/* 03 FRAY. A knitted name with one loose end.
 * The panel is one single yarn: every stitch is a real loop of tube, hooked through the loop below it.
 * Pull, and the yarn leaves the fabric stitch by stitch, in the reverse of the order it was knitted.
 * It keeps the wave of its stitches, and it piles up on the table wherever your hand lets it fall. */
import { Stage, CAP, calm } from '../engine/stage.js';
import { room, start, el } from '../engine/frame.js';
import { context, Program, pass, texture, target, warm, GLSL } from '../engine/gl.js';
import { clamp, lerp, damp, smooth } from '../engine/math.js';

/* ---------------------------------------------------------------- measures, in stitch widths */
const C = 36, H = 0.77, YARN = 0.232, FLOAT = 0.5;           // stitches per row, height of a row, yarn radius, height of the fabric's middle
const PER = 4, GIVE = 1.2, DS = GIVE / PER, TAIL = 7;        // rope points per stitch, length a stitch gives up, loose end
const NS = 26, ANGLE = -0.055, L = (() => { const v = [-0.60, 0.50, 0.62], l = Math.hypot(...v); return v.map((x) => x / l); })();
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const persp = (fov, asp, n, f) => { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); };
const ortho = (w, h, n, f) => new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, 2 / (n - f), 0, 0, 0, (f + n) / (n - f), 1]);
const look = (e, at, up = [0, 1, 0]) => { const z = unit(sub(e, at)), x = unit(cross(up, z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]); };

/* the knitting chart: one sign per stitch, drawn by hand from the letters of the site */
const CHART = `
#######        #  ####    ####
########       #  ####    ####
#########     ### #####  #####
#########     ###  ####  ####
#########     ###  ##########
#########    #####  ########
#########    #####  ########
########     #####   ######
#######     #######  ######
#######     #######   ####
########    #######   ####
########   #########  ####
#### ####  #########  ####
#### ####  #########  ####
####  ### ########### ####
####  ### ########### ####`.split('\n').slice(1);

/* ---------------------------------------------------------------- one loop of yarn: left half, the right half mirrors it */
const HELD = [[-0.50, -0.74, -0.26], [-0.23, -0.67, -0.17], [-0.105, -0.42, 0.07], [-0.165, -0.10, 0.23], [-0.285, 0.28, 0.22], [-0.345, 0.58, 0.02], [-0.215, 0.82, -0.20], [0, 0.90, -0.26]];
const FREE = [[-0.50, -0.74, -0.26], [-0.25, -0.68, -0.16], [-0.16, -0.42, 0.04], [-0.25, -0.05, 0.15], [-0.345, 0.27, 0.16], [-0.355, 0.60, 0.15], [-0.215, 0.87, 0.13], [0, 0.97, 0.12]];
function loop(half, n) {
  const p = [...half, ...half.slice(0, -1).reverse().map(([x, y, z]) => [-x, y, z])], m = p.length - 1, at = (i) => { const k = Math.floor(i / m), q = p[i - k * m]; return [q[0] + k, q[1], q[2]]; };
  const cr = (u) => { const i = Math.floor(u), f = u - i, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2); return b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f * f * f)); };
  const N = 600, len = [0]; let prev = cr(0); for (let i = 1; i <= N; i++) { const q = cr(i / N * m); len.push(len[i - 1] + Math.hypot(...sub(q, prev))); prev = q; }
  const out = []; for (let k = 0, i = 0; k <= n; k++) { const s = len[N] * k / n; while (i < N - 1 && len[i + 1] < s) i++; const u = (i + (s - len[i]) / (len[i + 1] - len[i])) / N * m, a = cr(u - 0.02), b = cr(u + 0.02); out.push({ p: cr(u), t: unit(sub(b, a)) }); }
  return { out, len: len[N] };
}

/* ---------------------------------------------------------------- shaders */
const f = (v) => { const s = String(v); return /[.e]/.test(s) ? s : s + '.'; };
const COMMON = `
#define C ${C}
#define H ${f(H)}
#define YR ${f(YARN)}
#define TAIL ${f(TAIL)}
#define PER ${f(PER)}
uniform mat4 uVP; uniform float uFront, uFat, uFlat, uAng; uniform vec2 uMid; uniform int uRows; uniform sampler2D uMap; uniform vec4 uTug, uTugV, uPull;
layout(location = 0) in vec4 aA; layout(location = 1) in vec4 aB; layout(location = 2) in vec3 aTA; layout(location = 3) in vec3 aTB;
out vec3 vP, vT, vS, vC; out vec4 vK;
float h1(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
const vec3 CREAM = vec3(.80, .695, .545), RED = vec3(.335, .0095, .0165);
vec3 dye(int c, int r){ vec4 m = texelFetch(uMap, ivec2(c, r), 0); return mix(CREAM * (.95 + .1 * m.g), RED * (.88 + .24 * m.g), m.r); }
/* hand-made: rows are never quite straight, and the cloth gives where it is pulled */
vec2 give(vec2 p){ p += vec2(.16 * sin(p.y * .31 + 1.) + .05 * sin(p.y * 1.3), .20 * sin(p.x * .21 + .6) + .04 * sin(p.x * .9));
  vec2 a = p - uTug.xy, b = p - uPull.xy; p += uTugV.xy * exp(-dot(a, a) / uTug.z) + uPull.zw * exp(-dot(b, b) * .035); return p; }
vec2 lie(vec2 p){ p = give(p); float s = sin(uAng), c = cos(uAng); return mat2(c, s, -s, c) * p + uMid; }
void tube(vec3 P, vec3 T, float v, float fat){
  vec3 S = vec3(T.y, -T.x, 0.); S = normalize(length(S) < 1e-4 ? vec3(1, 0, 0) : S); vec3 U = cross(T, S); if (U.z < 0.) U = -U;
  float c = sqrt(max(1. - v * v, 0.)); vP = P + YR * fat * (S * v + U * c * uFlat) + vec3(0, 0, (1. - uFlat) * YR * 1.04); vT = T; vS = S; gl_Position = uVP * vec4(vP, 1.);
}`;
const STITCH = COMMON + `
void main(){
  int c = gl_InstanceID % C, r = gl_InstanceID / C, k = uRows - 1 - r; bool ev = (k & 1) == 0; float id = float(k * C + (ev ? C - 1 - c : c)), gone = uFront - id;
  if (gone >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float up = k == 0 ? 1. : uFront - float((k - 1) * C + (((k - 1) & 1) == 0 ? C - 1 - c : c)) - 1., open = smoothstep(-.5, 4., k == 0 ? 9. : up), pulled = clamp(gone, 0., 1.), next = smoothstep(-6., 0., gone);
  float s = aA.w, v = aB.w, g = h1(float(gl_InstanceID) + 3.7), g2 = h1(float(gl_InstanceID) * 1.7 + 11.), g3 = h1(float(gl_InstanceID) * 2.3 + 5.);
  vec3 p = mix(aA.xyz, aB.xyz, open), t = mix(aTA, aTB, open);
  p.x += open * (p.y + .74) * (g - .5) * .20; p.z += open * (g2 - .3) * .18 * smoothstep(-.2, .9, p.y); p.y += open * (g3 - .5) * .16 * smoothstep(-.4, .9, p.y);
  p.xy *= vec2(1. + (g3 - .5) * .05, 1. + (g - .5) * .05); p.xy += (vec2(g, g2) - .5) * .045 * sin(s * 3.1416); p.z += next * .10 * smoothstep(-.5, .5, p.y);
  /* the yarn turns round at the end of a row */
  float lo = 1. - smoothstep(0., .16, s), hi = smoothstep(.84, 1., s), turn = ev ? -1. : 1.;
  if (c == 0) { p.y += lo * turn * H * .5; p.x -= sin(clamp(s / .2, 0., 1.) * 3.1416) * .0; p.z += lo * .2; }
  if (c == C - 1 && k > 0) { p.y -= hi * turn * H * .5; p.z += hi * .2; }
  /* the loop that is going now shrinks towards the side the yarn has not left yet */
  vec3 E = vec3(ev ? -.5 : .5, -.74, -.26); p = mix(p, E, pulled); 
  vec2 b = vec2(float(c) + .5 - float(C) * .5, (float(r) + .5 - float(uRows) * .5) * H), q = lie(b + p.xy), q2 = lie(b + p.xy + t.xy * .05);
  vec3 T = normalize(vec3((q2 - q) / .05, t.z)); vC = dye(c, r); vK = vec4(v, s * 6., g, 1. - pulled); tube(vec3(q, ${f(FLOAT)} + p.z), T, v, uFat * (.97 + .08 * g2));
}`;
const ROPE = COMMON + `
uniform sampler2D uRope; uniform float uQ; uniform int uN;
vec4 at(int i){ i = clamp(i, 0, uN); return texelFetch(uRope, ivec2(i & 511, i >> 9), 0); }
vec3 dyeAt(float k){ if (k < 0.) return mix(RED, CREAM, smoothstep(.95, 1.15, k + TAIL)); int i = int(k), r = i / C, j = i - r * C; return dye((r & 1) == 0 ? C - 1 - j : j, uRows - 1 - r); }
void main(){
  float q = min(float(gl_InstanceID) + aA.w, uQ), x = q * PER, u = fract(x), u2 = u * u, u3 = u2 * u; int i = int(floor(x)); vec4 a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
  vec4 w = vec4(1. - 3. * u + 3. * u2 - u3, 4. - 6. * u2 + 3. * u3, 1. + 3. * u + 3. * u2 - 3. * u3, u3) / 6., e = vec4(-1. + 2. * u - u2, -4. * u + 3. * u2, 1. + 2. * u - 3. * u2, u2) * .5;
  vec4 p = a * w.x + b * w.y + c * w.z + d * w.w; vec3 D = (a * e.x + b * e.y + c * e.z + d * e.w).xyz * PER, S = vec3(normalize(vec2(D.y, -D.x) + 1e-5), 0.), G = D / max(length(D), .2);
  /* it remembers its stitches: one wave for each, flattened by the pull */
  float was = smoothstep(TAIL - 1.5, TAIL + .5, q), A = mix(.27, .05, p.w) * mix(.22, 1., was) * (.70 + .30 * sin(q * 1.13) * sin(q * .37 + 1.) + .30 * sin(q * 2.9 + .4) * .5 + .15) * smoothstep(0., .8, uQ - q) * smoothstep(0., .8, q), ph = 6.2832 * q + 1.5 * sin(q * .61) + .7 * sin(q * 1.7), cs = cos(ph), sn = sin(ph);
  p.xyz += S * A * cs + G * A * .42 * sin(2. * ph); p.z += A * .55 * (1. - cos(2. * ph)); D += (S * -A * sn + G * A * .84 * cos(2. * ph) + vec3(0, 0, A * 1.1 * sin(2. * ph))) * 6.2832;
  float k = q - TAIL, fr = fract(k); vC = mix(dyeAt(k - 1.), dyeAt(k), smoothstep(0., .14, k < 0. ? 1. : fr)); vK = vec4(aB.w, q * 2.6, h1(floor(q)), 1.); float full = 1. + .24 * smoothstep(.915, .95, p.w); if (float(gl_InstanceID) > uQ) { gl_Position = vec4(2., 2., 2., 1.); return; }
  tube(p.xyz, normalize(D), aB.w, uFat * full);
}`;
const LIGHT = `precision highp sampler2DShadow;
uniform sampler2DShadow uShadow; uniform sampler2D uH1, uH2, uLeaf; uniform mat4 uLVP; uniform vec2 uExt, uLs, uSwing; uniform vec3 uEye; uniform int uTaps; uniform vec4 uWin; uniform float uWide;
const vec3 L = vec3(${L.map((v) => f(+v.toFixed(5))).join(',')}), SUN = vec3(1., .870, .690) * 3.15, SKY = vec3(.90, .91, .97) * .84;
const vec2 DISK[16] = vec2[16](vec2(.177, 0.), vec2(-.225, .207), vec2(.034, -.394), vec2(.285, .372), vec2(-.522, -.092), vec2(.494, -.314), vec2(-.166, .615), vec2(-.315, -.606), vec2(.685, .250), vec2(-.712, .294), vec2(.343, -.734), vec2(.254, .809), vec2(-.763, -.444), vec2(.895, -.183), vec2(-.541, .780), vec2(-.105, -.985));
${GLSL.hash}${GLSL.tone}
float shut(float x, float a, float b, float s){ return smoothstep(a - s, a + s, x) * (1. - smoothstep(b - s, b + s, x)); }
/* the sun comes through a window with a plant in front of it */
float window(vec3 p){ vec2 g = p.xy - L.xy / L.z * p.z - uWin.xy; g.y += g.x * .10; float a = g.y * uWin.z, b = (g.x - g.y * (L.x / L.y)) * uWin.z, s = .62;
  float px = shut(b, -28.5, -12.6, s) + shut(b, -11.2, 4.7, s) + shut(b, 6.1, 22., s), py = shut(a, -27., -6.4, s) + shut(a, -5., 15.6, s);
  vec2 l = vec2(g.x + g.y * .5, g.y) * uWin.z * .0225 + vec2(.42, .52); float leaf = textureLod(uLeaf, l + uSwing, 1.5).r * .75 + textureLod(uLeaf, l.yx * 1.3 + vec2(.27, .13) - uSwing.yx * 1.4, 3.).r * .45; return px * py * (1. - .82 * min(leaf, 1.)); }
float sunny(vec3 p, vec3 n, float soft){ vec3 c = (uLVP * vec4(p + n * .03 + L * .06, 1.)).xyz * .5 + .5; float s = 0.; for (int i = 0; i < uTaps; i++) s += texture(uShadow, vec3(c.xy + DISK[i] * soft * uLs, c.z)); return s / float(uTaps); }
float open(vec3 p, float k1, float k2){ vec2 q = p.xy / uExt * .5 + .5; float a = texture(uH1, q).r, b = texture(uH2, q).r; return 1. / (1. + k1 * clamp(a - p.z, 0., 1.5)) / (1. + k2 * clamp(b - p.z, 0., 1.3)); }
vec3 develop(vec3 c){ vec2 v = gl_FragCoord.xy * vec2(uWide, uWin.w) - .5; c *= 1. - .34 * dot(v, v); return srgb(aces(c * .60)); }`;
const TABLE_VS = `uniform mat4 uVP; out vec3 vP; void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1.; vP = vec3(p * 160., 0.); gl_Position = uVP * vec4(vP, 1.); }`;
const TABLE = LIGHT + `in vec3 vP; uniform sampler2D uGrain; void main(){
  vec2 g = vP.xy * vec2(.0105, .055); vec3 w = texture(uGrain, g).rgb * .65 + texture(uGrain, g * vec2(2.3, 2.1) + .37).rgb * .35; float line = w.r - .5, wear = w.g - .5;
  vec3 N = normalize(vec3(-(texture(uGrain, g + vec2(0., .004)).r - texture(uGrain, g - vec2(0., .004)).r) * .5 * vec2(.15, 1.), 1.)), V = normalize(uEye - vP), alb = vec3(.655, .550, .425) * (1. + line * .16 + wear * .10);
  float sun = window(vP); sun *= sunny(vP, vec3(0, 0, 1), .30); float ao = open(vP, 1.5, 1.05); vec3 col = alb * (SUN * sun * max(dot(N, L), 0.) + SKY * ao + vec3(1., .80, .62) * .10 * ao);
  vec3 h = normalize(V + L); col += SUN * sun * pow(max(dot(N, h), 0.), 26.) * .035; o = vec4(develop(col), 1.); }`;
const WOOL = LIGHT + `in vec3 vP, vT, vS, vC; in vec4 vK; uniform sampler2D uFib; void main(){
  float v = clamp(vK.x, -.999, .999), c = sqrt(1. - v * v); vec3 T = normalize(vT), S = normalize(vS - T * dot(vS, T)), U = cross(T, S); if (U.z < 0.) U = -U; vec3 N = S * v + U * c, E = S * c - U * v;
  /* three plies twisted together, each a bundle of fibres twisted the other way */
  float th = asin(v), psi = th * .4775 + vK.y + vK.z, q = fract(psi) * 2. - 1.; vec2 g = normalize(vec2(1.62, 2.06)); float ply = sqrt(max(1. - q * q * .92, 0.));
  vec2 fc = vec2((-g.y * vK.y * .62 + g.x * th * .232) * .42 + vK.z, psi * .15 + th * .05 + vK.z * 3.); float fw = 1. - smoothstep(.35, 1., fwidth(psi) * 1.6), fib = clamp((texture(uFib, fc).r - .5) * 1.7 + (texture(uFib, fc * vec2(2.1, 2.6) + .3).r - .5) * 1.1, -.6, .6);
  N = normalize(N + (T * g.x + E * g.y) * (q * .66 / (ply + .26) * fw + fib * .62 * fw)); vec3 V = normalize(uEye - vP);
  float crease = mix(.78, mix(.34, 1., smoothstep(.0, .66, ply)), fw), ao = open(vP, 2.6, .85) * mix(1., .62, v * v * v * v) * crease, sh = sunny(vP, N, .085) * window(vP), nl = dot(N, L), nv = max(dot(N, V), 0.);
  vec3 alb = vC * (1. + fib * .62) * (.94 + .12 * vK.z), deep = mix(alb * alb * 1.25, alb, clamp(ao * 1.25, 0., 1.)), halo = pow(1. - nv, 2.4) * mix(vC, vec3(1.), .22);
  vec3 sun = SUN * sh * (deep * clamp((nl + .30) / 1.30, 0., 1.) * mix(.72, 1., ao) + halo * .16 * clamp(nl + .6, 0., 1.)), sky = SKY * ao * (deep * (.62 + .38 * N.z) + halo * .16), warm = vec3(1., .72, .50) * alb * .13 * ao;
  o = vec4(develop(sun + sky + warm), 1.); }`;
const FUZZ = LIGHT + `in vec3 vP, vT, vS, vC; in vec4 vK; uniform sampler2D uHair; uniform float uHaze; void main(){ float v = vK.x, a = texture(uHair, vec2(vK.y * .155 + vK.z, v * .5 + .5)).r * uHaze * smoothstep(1., .75, abs(v)) * vK.w; if (a < .004) discard;
  float sh = sunny(vP + vec3(0, 0, .1), vec3(0, 0, 1), .16) * window(vP), ao = open(vP, 3.4, .9); a *= mix(.25, 1., ao) * mix(.42, 1., smoothstep(.30, .62, abs(v))); vec3 col = vC * (SUN * sh * .62 + SKY * .9) * mix(.35, 1., ao); o = vec4(develop(col), 1.) * a; }`;
const TALL = `in vec3 vP; void main(){ o = vec4(vP.z, 0., 0., 1.); }`, NONE = `#version 300 es\nprecision mediump float; void main(){}`;
const GAUSS = `uniform sampler2D uT; uniform vec2 uDir, uSize; void main(){ vec2 p = gl_FragCoord.xy / uSize; float s = 0., w = 0.; for (int i = -6; i <= 6; i++) { float x = float(i) / 3., k = exp(-x * x * .9); s += texture(uT, p + uDir * float(i)).r * k; w += k; } o = vec4(s / w, 0., 0., 1.); }`;

/** Wait until the graphics card has done everything it was given, without stopping the page. */
const settle = async (gl) => { const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); while (gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED) await new Promise((r) => setTimeout(r, 8)); gl.deleteSync(f); };

/* ---------------------------------------------------------------- pictures the shaders need, drawn once */
const rnd = (() => { let s = 7; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296; })();
const paper = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h); return c; };
const hairs = () => paper(1024, 128, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.lineCap = 'round';
  for (let i = 0; i < 1500; i++) { const x = rnd() * w, up = rnd() < 0.5 ? -1 : 1, len = 22 + rnd() * 70, out = Math.pow(rnd(), 1.7) * 60, y0 = 64 + up * rnd() * 26, bend = (rnd() - 0.5) * 46; g.strokeStyle = `rgba(255,255,255,${0.10 + rnd() * 0.42})`; g.lineWidth = 0.7 + rnd() * 1.1;
    for (const o of [-w, 0, w]) { g.beginPath(); g.moveTo(x + o, y0); g.quadraticCurveTo(x + o + len * 0.5, y0 + up * out * 0.15 + bend * 0.4, x + o + len, clamp(y0 + up * out + bend * 0.2, 3, h - 3)); g.stroke(); } } });
const fibres = () => paper(256, 256, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1900; i++) { const x = rnd() * w, y = rnd() * h, len = 40 + rnd() * 130, b = rnd() < 0.5 ? 0 : 255; g.strokeStyle = `rgba(${b},${b},${b},${0.08 + rnd() * 0.22})`; g.lineWidth = 0.8 + rnd() * 2; const dy = (rnd() - 0.5) * 16; for (const ox of [-w, 0]) for (const oy of [-h, 0, h]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.bezierCurveTo(x + ox + len * 0.3, y + oy + dy, x + ox + len * 0.7, y + oy - dy, x + ox + len, y + oy + dy * 0.3); g.stroke(); } } });
const planks = () => paper(1024, 512, (g, w, h) => { g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { const y = rnd() * h, x = rnd() * w, len = 200 + rnd() * 900, b = rnd() < 0.5; g.strokeStyle = b ? `rgba(60,128,128,${0.05 + rnd() * 0.12})` : `rgba(196,128,128,${0.05 + rnd() * 0.12})`; g.lineWidth = 0.6 + rnd() * rnd() * 5; const a = 5 + rnd() * 9, ph = rnd() * 6; for (const ox of [-w, 0]) for (const oy of [-h, 0, h]) { g.beginPath(); for (let k = 0; k <= 24; k++) { const X = x + ox + len * k / 24, Y = y + oy + Math.sin(k * 0.26 + ph) * a * 0.4; k ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.stroke(); } }
  for (let i = 0; i < 60; i++) { const x = rnd() * w, y = rnd() * h, r = 40 + rnd() * 120; for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { const q = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); const b = rnd() < 0.5 ? 60 : 196; q.addColorStop(0, `rgba(128,${b},128,.12)`); q.addColorStop(1, `rgba(128,${b},128,0)`); g.fillStyle = q; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2); } } });
/* soft without the canvas's own filter, which Safari ignores: twice down to a quarter, by halves, and up again */
const soften = (g, w, h) => { for (let k = 0; k < 2; k++) { let from = g.canvas; for (const n of [2, 4]) { const c = document.createElement('canvas'); c.width = w / n; c.height = h / n; c.getContext('2d').drawImage(from, 0, 0, w / n, h / n); from = c; } g.drawImage(from, 0, 0, w, h); } };
const leaves = () => paper(512, 512, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.strokeStyle = '#fff';
  const twig = (x, y, a, n, size) => { for (let i = 0; i < n; i++) { const nx = x + Math.cos(a) * size * 0.8, ny = y + Math.sin(a) * size * 0.8; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); for (const s of [-1, 1]) { const b = a + s * (0.75 + rnd() * 0.35), l = size * (1.1 + rnd() * 0.5) * (1 - i / n * 0.45), wd = l * 0.27; g.save(); g.translate(nx, ny); g.rotate(b); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.45, -wd * 1.5, l, 0); g.quadraticCurveTo(l * 0.45, wd * 1.5, 0, 0); g.fill(); g.restore(); } x = nx; y = ny; a += (rnd() - 0.42) * 0.32; } };
  twig(30, 60, 0.35, 8, 44); twig(500, 470, 3.6, 7, 42); twig(20, 480, -0.7, 5, 36); soften(g, w, h); });

/* ---------------------------------------------------------------- the room */
start(async () => {
  window.__ready = false;
  const { ui, sound } = room(), stage = new Stage({ dpr: 2, budget: 3.2 }), P = stage.pointer, gl = context(stage.canvas, { antialias: true });
  stage.canvas.setAttribute('aria-label', 'A knitted panel that says RAY, with one loose end. Drag the end to unravel it.');
  await settle(gl); const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const table = new Program(gl, TABLE, TABLE_VS), knit = new Program(gl, WOOL, STITCH), rope = new Program(gl, WOOL, ROPE), knitF = new Program(gl, FUZZ, STITCH), ropeF = new Program(gl, FUZZ, ROPE), knitH = new Program(gl, TALL, STITCH), ropeH = new Program(gl, TALL, ROPE), knitS = new Program(gl, NONE, STITCH), ropeS = new Program(gl, NONE, ROPE), gauss = new Program(gl, GAUSS);

  /* --- the pattern: RAY, sampled from its outlines, one square per stitch */
  let rows = 26, total = C * rows, portrait = false; const map = { data: null, tex: null }, LETTER = 16;
  const chart = () => { map.data = new Uint8Array(C * rows * 4); const y0 = Math.round((rows - LETTER) / 2); for (let r = 0; r < rows; r++) for (let c = 0; c < C; c++) { const o = (r * C + c) * 4, line = CHART[LETTER - 1 - (r - y0)]; map.data[o] = line?.[c - 3] === '#' ? 255 : 0; map.data[o + 1] = rnd() * 255; map.data[o + 3] = 255; }
    if (map.tex) gl.deleteTexture(map.tex.tex); map.tex = texture(gl, null, { w: C, h: rows, data: map.data, filter: gl.NEAREST }); };

  /* --- one mesh for a loop: half a tube, open towards the table */
  const mesh = (n, vs) => { const a = loop(HELD, n), b = loop(FREE, n), v = [], ix = []; for (let i = 0; i <= n; i++) for (const w of vs) v.push(...a.out[i].p, i / n, ...b.out[i].p, w, ...a.out[i].t, ...b.out[i].t); const m = vs.length; for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const q = i * m + j; ix.push(q, q + m, q + 1, q + 1, q + m, q + m + 1); }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); [4, 4, 3, 3].reduce((o, s, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, 56, o * 4); return o + s; }, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, n: ix.length }; };
  const fine = mesh(NS, [-1, -0.76, -0.32, 0.32, 0.76, 1]), rough = mesh(13, [-1, 0, 1]), flat = mesh(26, [-1, 0, 1]);
  const tex = { uHair: texture(gl, hairs(), { mip: true, wrap: gl.REPEAT }), uFib: texture(gl, fibres(), { mip: true, wrap: gl.REPEAT }), uGrain: texture(gl, planks(), { mip: true, wrap: gl.REPEAT }), uLeaf: texture(gl, leaves(), { mip: true, wrap: gl.REPEAT }) };
  if (aniso) for (const k in tex) { gl.bindTexture(gl.TEXTURE_2D, tex[k].tex); gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); }
  const MAXP = 512 * 16, data = new Float32Array(MAXP * 4), ropeTex = texture(gl, null, { w: 512, h: MAXP / 512, format: 'rgba32f', filter: gl.NEAREST });
  const SM = 2048, depth = gl.createTexture(), sfb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, depth); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SM, SM); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, sfb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0); gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null); await settle(gl); await warm(); for (const p of [table, knit, rope, knitF, ropeF]) if (p.u.uShadow) p.u.uShadow.unit = 14;
  const T = (w, h) => target(gl, w, h, { format: 'r16f' }), tall = T(1024, 1024), near = [T(512, 512), T(512, 512)], far = [T(192, 192), T(192, 192)];

  /* --- where things are */
  let ext = [32, 32], cam = {}, VP = null, LVP = null, vis = [60, 37.5], mid = [0, 1.6], win = [0, 0, 1, 0], sway = [0, 0]; const DIST = 88, FOV = 2 * Math.atan(18.75 / DIST);
  const give = (x, y) => { x += 0.16 * Math.sin(y * 0.31 + 1) + 0.05 * Math.sin(y * 1.3); y += 0.20 * Math.sin(x * 0.21 + 0.6) + 0.04 * Math.sin(x * 0.9); return [x, y]; };
  const lie = (x, y) => { [x, y] = give(x, y); const s = Math.sin(ANGLE), c = Math.cos(ANGLE); return [c * x - s * y + mid[0], s * x + c * y + mid[1]]; };
  const spot = (id) => { const k = Math.floor(id / C), j = id - k * C, ev = !(k & 1); return { r: rows - 1 - k, c: ev ? C - 1 - j : j, ev, k }; };
  /** Where the yarn leaves the fabric when `fr` stitches are gone. */
  const anchorAt = (fr) => { const id = Math.min(Math.floor(fr), total - 1), u = clamp(fr - id), { r, c, ev, k } = spot(id), first = c === (ev ? C - 1 : 0), last = c === (ev ? 0 : C - 1), bx = c + 0.5 - C / 2, by = (r + 0.5 - rows / 2) * H, dy0 = first && k > 0 ? H / 2 : 0, dy1 = last ? -H / 2 : 0, s = ev ? 1 : -1; const p = lie(bx + s * lerp(0.5, -0.5, u), by - 0.74 + lerp(dy0, dy1, u)); return [p[0], p[1], FLOAT - 0.2]; };

  /* --- the loose yarn: points on a string, newest last, the last one tied to the fabric */
  const X = new Float32Array(MAXP), Y = new Float32Array(MAXP), Z = new Float32Array(MAXP), OX = new Float32Array(MAXP), OY = new Float32Array(MAXP), TN = new Float32Array(MAXP), PH = new Float32Array(MAXP), RR = new Float32Array(MAXP), CX = new Float32Array(MAXP), CY = new Float32Array(MAXP), AIR = 14;
  let front = 0, m = 0, anchor = [0, 0, 0], busy = 1, turnA = 0, home = []; const hand = { on: false, g: 0, x: 0, y: 0, z: 0, held: 0, taut: 0, was: false, laying: 0, first: 1e9, g0: 0, gi: 0, loose: 0 };
  const CELL = 0.4, GW = 256, GH = 256, topo = new Float32Array(GW * GH), base = new Float32Array(GW * GH), last = new Int32Array(GW * GH), over = new Int32Array(GW * GH);
  const cellOf = (x, y) => { const i = Math.round(x / CELL + GW / 2), j = Math.round(y / CELL + GH / 2); return i < 1 || j < 1 || i > GW - 2 || j > GH - 2 ? -1 : j * GW + i; };
  const under = () => { over.fill(-1); for (let r = 0; r < rows; r++) for (let c = 0; c < C; c++) { const k = rows - 1 - r, id = k * C + (k & 1 ? c : C - 1 - c); for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) { const p = lie(c + 0.17 + a * 0.33 - C / 2, (r + 0.25 + b * 0.5 - rows / 2) * H), q = cellOf(p[0], p[1]); if (q >= 0) over[q] = Math.max(over[q], id); } } };
  const layTail = () => { const a = anchorAt(0), way = portrait ? [[0, 0], [0.8, 1.2], [0.2, 3.4], [-2.6, 4.4], [-5.5, 3.4], [-9, 4.6]] : [[0, 0], [1.6, -0.9], [4.2, -0.8], [5.6, 1.3], [4.3, 3.2], [2.4, 2.6], [2.2, 0.9], [3.6, -0.2]], n = TAIL * PER; home = [];
    const cr = (u) => { const i = Math.min(Math.floor(u), way.length - 2), q = u - i, g = (k) => way[clamp(k, 0, way.length - 1)]; return [0, 1].map((d) => { const A = g(i - 1)[d], B = g(i)[d], D = g(i + 1)[d], E = g(i + 2)[d]; return 0.5 * (2 * B + (D - A) * q + (2 * A - 5 * B + 4 * D - E) * q * q + (3 * B - A - 3 * D + E) * q * q * q); }); };
    let u = 0, p = cr(0); for (let i = n; i >= 0; i--) { home[i] = [a[0] + p[0], a[1] + p[1]]; let q = p, g = 0; while (Math.hypot(q[0] - p[0], q[1] - p[1]) < DS && u < way.length - 1.001 && g++ < 400) { u += 0.004; q = cr(u); } p = q; } };
  const reset = () => { front = 0; m = TAIL * PER; for (let i = 0; i <= m; i++) { [X[i], Y[i]] = home[i]; OX[i] = X[i]; OY[i] = Y[i]; Z[i] = YARN; TN[i] = 0; } busy = 1; };

  /* --- the ball: when the last stitch is gone, the yarn winds itself up. Bands of turns, each band across the last. */
  const ball = { on: false, w: 0, t: 0, x: 0, y: 0, fx: 0, fy: 0, f0: 1, vx: 0, vy: 0, r: 1, wait: 0, held: false, hold: 0, keep: 0, join: 1, rush: false, tick: 0, Q: null }, size = (i) => Math.cbrt((i * DS + 3) * YARN * YARN * 0.75 / 0.80); let BD = null, BN = null;
  const wind = () => { BD = new Float32Array(MAXP * 3); BN = new Float32Array(MAXP * 3); let d = [1, 0, 0], n = [0, 0, 1], turns = 0; const pole = (b) => { const z = ((b * 0.618034 + 0.2) % 1) * 2 - 1, a = b * 2.39996, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), r * Math.sin(a), z]; };
    for (let i = 0; i < MAXP; i++) { const r = size(i); turns += DS / r / 6.2832; const b = Math.floor(turns / 6), a = pole(b), q = unit(cross(a, pole(b + 1))), w = ((turns % 6) - 3) * 2.05 * YARN / r, t = unit([0, 1, 2].map((k) => a[k] + q[k] * w)); n = unit([0, 1, 2].map((k) => lerp(n[k], t[k], 0.05))); const h = dot(n, d); n = unit([0, 1, 2].map((k) => n[k] - d[k] * h)); const c = cross(n, d); d = unit([0, 1, 2].map((k) => d[k] + c[k] * DS / r)); BD.set(d, i * 3); BN.set(n, i * 3); } };
  const turnTo = (i, tx, ty) => { const h = unit([tx - ball.x, ty - ball.y, 0]), D = unit([-h[1] * 0.75, h[0] * 0.75, 0.66]), k = dot(h, D), Tw = unit([0, 1, 2].map((j) => h[j] - D[j] * k)), N = cross(D, Tw), E = cross(D, N), d = BD.subarray(i * 3, i * 3 + 3), n = BN.subarray(i * 3, i * 3 + 3), e = cross(d, n); ball.Q = [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => D[r] * d[c] + N[r] * n[c] + E[r] * e[c])); };
  const roll = (dx, dy) => { const l = Math.hypot(dx, dy); if (l < 1e-5 || !ball.Q) return; const a = l / ball.r, u = [-dy / l, dx / l, 0], s = Math.sin(a), c = Math.cos(a), k = 1 - c, R = [c + u[0] * u[0] * k, u[0] * u[1] * k, u[1] * s, u[0] * u[1] * k, c + u[1] * u[1] * k, -u[0] * s, -u[1] * s, u[0] * s, c], Q = ball.Q; ball.Q = [0, 1, 2].flatMap((r) => [0, 1, 2].map((q) => R[r * 3] * Q[q] + R[r * 3 + 1] * Q[3 + q] + R[r * 3 + 2] * Q[6 + q])); };
  function balled(dt) {
    const px = ball.x, py = ball.y, all = front >= total; let n = Math.floor(ball.w);
    if (ball.held) { const p = place(P.x, P.y, ball.r), dx = p[0] - px, dy = p[1] - py, l = Math.hypot(dx, dy), k = l > 0 ? Math.min(1, 80 * dt / l) * (1 - Math.exp(-dt * 15)) : 0; ball.x += dx * k; ball.y += dy * k; ball.vx = lerp(ball.vx, dx * k / dt, 0.3); ball.vy = lerp(ball.vy, dy * k / dt, 0.3); }
    else if (back || CAP) { const k = smooth(0, 0.9, front / ball.f0); ball.x = lerp(home[0][0], ball.fx, k); ball.y = lerp(home[0][1], ball.fy, k); }
    else if (all && ball.t < 1) { ball.x = damp(ball.x, mid[0], 1.5, dt); ball.y = damp(ball.y, mid[1] - 0.5, 1.5, dt); }
    else { const f = Math.exp(-dt * 1.1); ball.vx *= f; ball.vy *= f; if (Math.hypot(ball.vx, ball.vy) < 0.15) ball.vx = ball.vy = 0; ball.x += ball.vx * dt; ball.y += ball.vy * dt; }
    if (!back && !CAP) { const bx = vis[0] / 2 - ball.r - 0.5, by = vis[1] / 2 - ball.r - 1.5; if (Math.abs(ball.x) > bx) { ball.x = Math.sign(ball.x) * bx; ball.vx *= -0.6; } if (Math.abs(ball.y) > by) { ball.y = Math.sign(ball.y) * by; ball.vy *= -0.6; } }
    if (all && ball.t < 1) { /* winding up what lies on the table */
      ball.t = Math.min(1, ball.t + dt / 3.8 * (ball.rush ? 4 : 1)); const e = ball.t; ball.w = (e < 0.5 ? 4 * e * e * e : 1 - Math.pow(-2 * e + 2, 3) / 2) * (m - 20); n = Math.floor(ball.w); const j = Math.min(m, n + 24); turnTo(n, X[j], Y[j]);
      const now = Math.floor(ball.w / 60); if (now !== ball.tick) { ball.tick = now; sound.tone({ f: 260 + e * 420, to: 200 + e * 300, type: 'triangle', d: 0.05, g: 0.03 }); } if (e >= 1 && ball.rush) { ball.rush = false; knitBack(); } }
    else if (all) { ball.w = Math.min(m - 20, ball.w + 400 * dt); n = Math.floor(ball.w); roll(ball.x - px, ball.y - py); }
    else { /* one strand runs from the ball to the fabric; what it lacks comes off the ball */
      n = m - Math.max(6, Math.round(Math.hypot(anchor[0] - ball.x, anchor[1] - ball.y) / DS)); ball.w = n; if (n < 4 || front <= 0) { ball.on = ball.held = false; return; } turnTo(n, anchor[0], anchor[1]); }
    ball.r = size(n); const Q = ball.Q, z0 = ball.r + YARN * 0.6; for (let i = 0; i <= n; i++) { const r = size(i), a = BD[i * 3] * r, b = BD[i * 3 + 1] * r, c = BD[i * 3 + 2] * r; X[i] = ball.x + Q[0] * a + Q[1] * b + Q[2] * c; Y[i] = ball.y + Q[3] * a + Q[4] * b + Q[5] * c; Z[i] = z0 + Q[6] * a + Q[7] * b + Q[8] * c; TN[i] = 0.95; OX[i] = X[i]; OY[i] = Y[i]; }
    if (!all) { ball.join = Math.min(1, ball.join + dt * 5); const J = ball.join; for (let i = n + 1; i <= m; i++) { const u = (i - n) / (m + 1 - n); X[i] = OX[i] = lerp(X[i], lerp(X[n], anchor[0], u), J); Y[i] = OY[i] = lerp(Y[i], lerp(Y[n], anchor[1], u), J); Z[i] = lerp(Z[i], lerp(Z[n], 1.2, Math.min(1, u * 1.15)), J); TN[i] = 0.9; } }
    else { ball.join = 0; for (let it = 0; it < 5; it++) for (let i = n + 1, e = Math.min(m + 1, n + 460); i <= e; i++) follow(i, i - 1, DS, 0.96); }
  }

  const asBall = (fr) => { if (!BD) wind(); drop(); front = fr; m = Math.floor((TAIL + front) * PER); for (let i = 0; i <= m + 1; i++) { X[i] = OX[i] = home[0][0]; Y[i] = OY[i] = home[0][1]; Z[i] = YARN; } Object.assign(ball, { on: true, t: 1, w: m - 20, fx: mid[0], fy: mid[1] - 0.5, f0: total, x: mid[0], y: mid[1] - 0.5, vx: 0, vy: 0, held: false, join: 1, rush: false }); turnTo(Math.max(0, m - 20), mid[0] + 20, -6); };

  /** Move one point so that it is no further than `d` from its neighbour. */
  const follow = (i, j, d, k) => { const dx = X[i] - X[j], dy = Y[i] - Y[j], l = Math.hypot(dx, dy); if (l > d) { const s = (l - d) / l * k; X[i] -= dx * s; Y[i] -= dy * s; } };
  const apart = (i, j, d) => { const dx = X[i] - X[j], dy = Y[i] - Y[j], l = Math.hypot(dx, dy); if (l < d && l > 1e-5) { const s = (d - l) / l * 0.12; X[i] += dx * s; Y[i] += dy * s; X[j] -= dx * s; Y[j] -= dy * s; } };
  function string(dt) {
    m = Math.floor((TAIL + front) * PER); const lo = Math.max(0, (hand.on ? Math.floor(hand.g) : m) - 320), gi = Math.ceil(hand.g); anchor = anchorAt(front); const tie = m + 1, loose = ball.on && front >= total; if (!loose) { X[tie] = anchor[0]; Y[tie] = anchor[1]; } if (ball.on) balled(dt); const wound = ball.on ? Math.floor(ball.w) : -1;
    /* yarn on the table stays where it lies; only the stretch between hand and fabric has some swing in it */
    const slip = Math.pow(0.0006, dt), swing = hand.on ? gi + 1 : hand.loose > 0 ? hand.gi : m + 1; hand.loose -= dt;
    for (let i = lo; i <= m; i++) { let vx = 0, vy = 0; if (i >= swing) { vx = (X[i] - OX[i]) * slip; vy = (Y[i] - OY[i]) * slip; const v = Math.hypot(vx, vy) / dt, lim = 30; if (v < 0.35) vx = vy = 0; else if (v > lim) { vx *= lim / v; vy *= lim / v; } } OX[i] = X[i]; OY[i] = Y[i]; X[i] += vx; Y[i] += vy; }
    const free = hand.on && hand.laying > 0 ? Math.max(0, gi - AIR) : gi, pin = () => { if (!hand.on) return; const a = Math.min(gi, m), b = a + 1, dx = X[b] - hand.x, dy = Y[b] - hand.y, l = Math.hypot(dx, dy) || 1, fr = (a - hand.g) * DS; X[a] = hand.x + dx / l * fr; Y[a] = hand.y + dy / l * fr; };
    /* it runs through the hand and falls in loops: every point that has passed gets its place on the next loop */
    if (hand.on && hand.laying > 0) for (let i = Math.max(0, hand.first, Math.min(hand.g0, gi) - AIR); i < gi; i++) { const e = clamp((hand.g - i) / AIR), k = e * e * (3 - 2 * e) * RR[i]; X[i] = CX[i] + Math.cos(PH[i]) * k; Y[i] = CY[i] + Math.sin(PH[i]) * k; }
    hand.g0 = gi;
    if (!ball.on) for (let it = 0; it < 6; it++) {
      pin(); const from = hand.on ? gi : lo;
      for (let i = m; i >= from; i--) if (i > lo - 1) follow(i, i + 1, DS, i === m ? 1 : 0.9);
      if (hand.on) { pin(); for (let i = gi + 1; i <= m; i++) follow(i, i - 1, DS, 0.9); for (let i = Math.min(free, m) - 1; i >= lo; i--) follow(i, i + 1, DS, 0.95); }
      for (let i = Math.max(from, lo); i < m - 1; i++) { apart(i, i + 2, DS * 1.72); if (i + 5 <= m) apart(i, i + 5, DS * 3.4); }
    }
    if (hand.on) { const n = tie - hand.g, k = smooth(0.86, 0.985, hand.taut) * 0.4; if (k > 0) for (let i = gi; i <= m; i++) { const u = (i - hand.g) / n; X[i] = lerp(X[i], lerp(hand.x, anchor[0], u), k); Y[i] = lerp(Y[i], lerp(hand.y, anchor[1], u), k); } }
    /* what lies on what: older yarn below, newer yarn on top, fabric under both */
    for (let i = 0; i < topo.length; i++) { topo[i] = over[i] >= front ? FLOAT + 0.42 : 0; last[i] = -99; }
    const fall = 1 - Math.exp(-dt * 16);
    for (let i = wound + 1; i <= m; i++) { if (ball.on && (front < total || i < wound + 16)) { if (front >= total) Z[i] += (YARN - Z[i]) * clamp((i - wound) / 16) * 0.5; continue; } const q = cellOf(X[i], Y[i]); let floor = 0; if (q >= 0) { if (i - last[q] > 9) base[q] = topo[q]; floor = base[q]; last[q] = i; const h = floor + YARN * 1.55; if (h > topo[q]) topo[q] = h; for (const o of [1, -1, GW, -GW]) { const w = q + o; if (i - last[w] > 9) { base[w] = topo[w]; } last[w] = i; if (h - 0.08 > topo[w]) topo[w] = Math.max(topo[w], h - 0.08); } }
      let z = floor + YARN; if (hand.on) { if (i >= gi) { const u = (i - hand.g) / (tie - hand.g); z = Math.max(z, lerp(hand.z, 0.3, u) * smooth(0.5, 0.95, hand.taut)); } else z = Math.max(z, hand.z * Math.pow(clamp(1 - (hand.g - i) / 14), 1.6)); } Z[i] += (z - Z[i]) * fall; }
    for (let i = wound + 2; i < m; i++) Z[i] = Z[i] * 0.6 + (Z[i - 1] + Z[i + 1]) * 0.2; if (!loose) { X[tie] = anchor[0]; Y[tie] = anchor[1]; Z[tie] = anchor[2]; } else Z[tie] = YARN; TN[tie] = TN[m];
    for (let i = wound + 1; i <= m; i++) { const want = hand.on && i >= hand.g - 1 ? smooth(0.8, 0.98, hand.taut) : hand.on && i > hand.g - 10 ? 0.5 : 0; TN[i] += (want - TN[i]) * (1 - Math.exp(-dt * (want > TN[i] ? 22 : 3.5))); }
    for (let i = 0; i <= tie; i++) { data[i * 4] = X[i]; data[i * 4 + 1] = Y[i]; data[i * 4 + 2] = Z[i]; data[i * 4 + 3] = TN[i]; }
    gl.bindTexture(gl.TEXTURE_2D, ropeTex.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 512, Math.floor(tie / 512) + 1, gl.RGBA, gl.FLOAT, data);
  }
  /** Set `n` more stitches free. New yarn starts exactly where the loop was. */
  const release = (n) => { const was = Math.floor((TAIL + front) * PER), to = Math.min(total, front + n); const f0 = front; front = to; const now = Math.floor((TAIL + front) * PER); for (let i = was + 1; i <= now; i++) { const a = anchorAt(clamp(i / PER - TAIL, 0, total)); X[i] = OX[i] = a[0]; Y[i] = OY[i] = a[1]; Z[i] = FLOAT + 0.3; TN[i] = hand.on ? 0.8 : 0; } ticks(Math.floor(front) - Math.floor(f0), 1); };
  const slide = (n) => { const a = Math.ceil(hand.g), lim = (TAIL + front) * PER - 6; hand.g = Math.min(hand.g + n, Math.max(lim, hand.g)); if (hand.first > 1e8) hand.first = a;
    for (let i = a; i <= Math.ceil(hand.g); i++) { RR[i] = 3.0 + 1.0 * Math.sin(i * 0.017) + 0.6 * Math.sin(i * 0.0071 + 2); turnA += DS / RR[i]; PH[i] = turnA; CX[i] = hand.x + 1.5 * Math.sin(i * 0.0043); CY[i] = hand.y + 1.9 * Math.sin(i * 0.0031 + 1); } hand.laying = 0.12; };
  let tick = 0; const ticks = (n, dir) => { if (n <= 0) return; tick += n; if (tick < 1) return; const k = Math.min(3, tick); tick = 0; for (let i = 0; i < k; i++) sound.tone({ f: (dir > 0 ? 1500 : 1900) + Math.random() * 900, to: 700, type: 'triangle', a: 0.001, d: 0.028, g: 0.045, when: (sound.ctx?.currentTime || 0) + i * 0.012, wet: 0.08 }); };

  /* --- controls */
  let back = 0, haul = 0, intro = false; const knitBack = () => { if (!(front > 0) || back) return; if (ball.on && ball.t < 1) { ball.rush = true; return; } back = 0.001; if (ball.on) { ball.fx = ball.x; ball.fy = ball.y; ball.f0 = front; ball.vx = ball.vy = 0; } }; ui.className = 'dock yarn-dock';
  const knitB = el('button', { type: 'button', className: 'chip', onclick: () => { drop(); hand.ghost = false; haul = 0; knitBack(); } }, 'Knit it back'), pullB = el('button', { type: 'button', className: 'chip', onclick: () => { back = 0; haul = Math.min(total, (Math.floor(front / C + 0.02) + 1) * C); } }, 'Pull a row'); ui.append(pullB, knitB);

  /* --- light, camera, size */
  const project = (p) => { const x = VP[0] * p[0] + VP[4] * p[1] + VP[8] * p[2] + VP[12], y = VP[1] * p[0] + VP[5] * p[1] + VP[9] * p[2] + VP[13], w = VP[3] * p[0] + VP[7] * p[1] + VP[11] * p[2] + VP[15]; return [(x / w * 0.5 + 0.5) * stage.w, (0.5 - y / w * 0.5) * stage.h]; };
  const place = (x, y, z) => { const a = stage.w / stage.h, k = Math.tan(cam.fov / 2), sx = (x / stage.w * 2 - 1) * k * a, sy = (1 - y / stage.h * 2) * k, d = [0, 1, 2].map((i) => cam.x[i] * sx + cam.y[i] * sy - cam.z[i]), s = (z - cam.e[2]) / d[2]; return [cam.e[0] + d[0] * s, cam.e[1] + d[1] * s]; };
  const camera = (dt) => { const a = stage.w / stage.h, q = !calm() && P.user ? [clamp(P.nx, -1, 1), clamp(P.ny, -1, 1)] : [0, 0], k = calm() || P.user ? 0 : 1, t = stage.t; sway[0] = damp(sway[0], q[0] * 5 + k * Math.sin(t * 0.3) * 1.6, 2.2, dt); sway[1] = damp(sway[1], q[1] * 3 + k * Math.cos(t * 0.23) * 1, 2.2, dt); const e = [sway[0], -13 + sway[1], DIST], d = DIST * vis[1] / 37.5; const E = [e[0], e[1], d], z = unit(E), x = unit(cross([0, 1, 0], z)), y = cross(z, x); cam = { e: E, x, y, z, fov: FOV }; VP = mul(persp(FOV, a, d * 0.5, d * 1.6), look(E, [0, 0, 0])); };
  const lightView = () => { const V = look(L.map((v) => v * 60), [0, 0, 0]), w = ext[0] * 1.02, h = ext[1] * 0.92; LVP = mul(ortho(w, h, 5, 130), V); return [1 / (2 * w), 1 / (2 * h)]; }; let ls = [0.01, 0.01];
  let ready = false; stage.onResize((w, h) => { const a = w / h, was = portrait; portrait = a < 0.85; const R = portrait ? 34 : 26; if (!ready || was !== portrait) { rows = R; total = C * rows; chart(); } vis = portrait ? [39.6, 39.6 / a] : [Math.max(37.5 * a, 58), Math.max(37.5, 58 / a)]; mid = portrait ? [0, 3.2] : [-1.6, 1.5]; ext = [Math.max(vis[0], 40) * 0.62, Math.max(vis[1], 30) * 0.66]; ext = [Math.max(...ext) , Math.max(...ext)]; win = portrait ? [1, 4, 0.80, 0] : [-1, 1, 0.9, 0]; ls = lightView(); if (!ready || was !== portrait) { layTail(); under(); reset(); } ready = true; });

  /* --- the hand */
  const near2 = (x, y) => { let k = -1, best = 1e9; for (let i = 0; i <= m; i++) { const d = (X[i] - x) ** 2 + (Y[i] - y) ** 2; if (d < best) { best = d; k = i; } } return [k, Math.sqrt(best)]; };
  const tug = { x: 0, y: 0, vx: 0, vy: 0, dx: 0, dy: 0, on: false, sx: 0, sy: 0 }, local = (x, y) => { x -= mid[0]; y -= mid[1]; const s = Math.sin(-ANGLE), c = Math.cos(-ANGLE); return [c * x - s * y, s * x + c * y]; };
  const grab = (x, y) => { const [k, d] = near2(x, y), l = local(x, y), row = Math.floor(l[1] / H + rows / 2), col = Math.floor(l[0] + C / 2), kk = rows - 1 - row, there = row >= 0 && row < rows && col >= 0 && col < C && kk * C + (kk & 1 ? col : C - 1 - col) >= front; back = 0; haul = 0;
    if (there && d > 2.2) { tug.on = true; tug.sx = l[0]; tug.sy = l[1]; tug.x = l[0]; tug.y = l[1]; return; }
    if (ball.on) { ball.held = true; ball.hold = 0; ball.keep = Math.floor(ball.w); ball.vx = ball.vy = 0; sound.tone({ f: 420, to: 300, type: 'sine', d: 0.08, g: 0.05 }); return; }
    hand.on = true; hand.g = clamp(k, 0, m - 3); hand.x = X[k]; hand.y = Y[k]; hand.held = 0; hand.was = false; hand.first = 1e9; hand.g0 = Math.ceil(hand.g); sound.tone({ f: 520, to: 380, type: 'sine', d: 0.07, g: 0.05 }); };
  const drop = () => { ball.held = false; if (hand.on) { const gi = Math.ceil(hand.g), n = m - gi; if (hand.taut > 0.9) for (let i = gi; i <= m; i++) { const u = (i - gi) / Math.max(n, 1), dx = anchor[0] - hand.x, dy = anchor[1] - hand.y, l = Math.hypot(dx, dy) || 1, w = Math.sin(u * 3.1416) * Math.sin(i * 0.24 + turnA) * 0.16; OX[i] = X[i] + dy / l * w; OY[i] = Y[i] - dx / l * w; } hand.loose = 0.8; hand.gi = gi; } hand.on = false; tug.on = false; };

  /* --- the autopilot: a quick show for the film, an unhurried one for visitors */
  const show = { from: 6, len: 9 }; const film = (t) => { const a = clamp((t - 1.15) / 2.3), b = clamp((t - 3.95) / 2.55), e = (k) => k * k * (3 - 2 * k), f = total * (e(a) - e(b)); if (f > 0 && !ball.on && a < 1) asBall(f); front = f; };
  stage.auto = (t) => { if (CAP) return {}; if (calm()) return { x: P.x, y: P.y, down: false }; const u = t - show.from; if (u < 0 || !VP) return {}; const k = clamp(u / show.len); if (show.a === undefined || u < 0.02) show.a = project([X[2], Y[2], 0]);
    if (k >= 1) { if (show.done === undefined) { show.done = t; } if (t - show.done > 2.5) knitBack(); if (front === 0 && t - show.done > 8) { show.from = t; show.done = undefined; show.a = undefined; } return { x: P.x, y: P.y, down: false }; }
    const e = smooth(0, 0.22, k), c = portrait ? project([mid[0] + 8, mid[1] + rows * H / 2 + 7, 0]) : project([mid[0] + 25.2, mid[1] + 1.5, 0]), r = stage.w * (portrait ? 0.10 : 0.028); return { x: lerp(show.a[0], c[0] + Math.cos(u * 3.1) * r * e, e), y: lerp(show.a[1], c[1] + Math.sin(u * 2.3) * r * 2.6 * e, e), down: true }; };

  /** How far the hand is from the place where the yarn leaves the fabric, and how much yarn there is in between. */
  const reach = () => { anchor = anchorAt(front); return Math.hypot(hand.x - anchor[0], hand.y - anchor[1]); }, spare = () => ((TAIL + front) * PER - hand.g) * DS;
  let still = 0, first = true, wait = false; if (!CAP && !calm()) { asBall(total); intro = true; back = 0.001; } const pullv = [0, 0];
  const draw = (prog, mesh, n, extra) => { prog.use().set(extra); gl.bindVertexArray(mesh.vao); gl.drawElementsInstanced(gl.TRIANGLES, mesh.n, gl.UNSIGNED_SHORT, 0, n); };
  stage.run((dt, t) => {
    camera(dt); const f0 = front; if (CAP && !P.user) film(t);
    if (P.pressed && intro) wait = true; if ((P.pressed && !intro) || (wait && !intro)) { wait = false; if (P.down) { drop(); hand.ghost = false; const p = place(P.x, P.y, 0.5); grab(p[0], p[1]); } } if (!hand.ghost && (P.released || (!P.down && (hand.on || tug.on || ball.held)))) drop();
    if (ball.on && front < total && (ball.held || haul)) { /* hold the ball and it gives no yarn away: the fabric has to */
      if (haul) { release(Math.min(haul - front, 70 * dt)); if (front >= haul - 0.01) haul = 0; }
      else { ball.hold += dt; ball.keep += 78 * PER * dt * smooth(0.4, 1.6, ball.hold); const need = (ball.keep + Math.hypot(ball.x - anchor[0], ball.y - anchor[1]) / DS) / PER - TAIL; if (need > front) release(Math.min(need - front, 300 * dt)); else ball.keep = Math.max(0, Math.floor(ball.w)); } }
    else if (haul && !hand.on) { hand.on = hand.ghost = hand.was = true; hand.g = Math.max(0, m - 14); const k = Math.round(hand.g); hand.x = X[k]; hand.y = Y[k]; hand.held = 1; hand.first = 1e9; hand.g0 = Math.ceil(hand.g); }
    if (hand.ghost && (!haul || front >= haul - 0.01)) { haul = 0; hand.ghost = false; if (hand.on) drop(); }
    if (hand.on) {
      const want = hand.ghost ? (portrait ? [mid[0] + 7 + Math.cos(t * 2.1), mid[1] + rows * H / 2 + 6 + Math.sin(t * 1.7)] : [mid[0] + C / 2 + 7 + Math.cos(t * 2.1), mid[1] + 1 + 2 * Math.sin(t * 1.7)]) : place(P.x, P.y, 1.2), sp = 95 * dt, dx = want[0] - hand.x, dy = want[1] - hand.y, l = Math.hypot(dx, dy), s = l > 0 ? Math.min(1, sp / l, 1) * (1 - Math.exp(-dt * 26)) : 0; hand.x += dx * s; hand.y += dy * s; hand.held += dt; hand.z = damp(hand.z, 2.1, 9, dt); hand.laying = Math.max(0, hand.laying - dt);
      let D = reach(), free = spare(); hand.taut = clamp(D / Math.max(free, 0.01), 0, 1.2); if (hand.taut > 0.93) hand.was = true;
      /* hand over hand: hold the yarn tight and it keeps coming */
      if (hand.was && hand.taut > 0.9 && hand.held > 0.6 && front < total) slide((hand.ghost ? 70 : P.auto ? 42 : 78) * smooth(2.5, 16, D) * smooth(0, 1.4, hand.held - 0.3) * dt * PER);
      else if (hand.was && hand.taut < 0.9) slide(Math.min((free * 0.93 - D) / DS, 520 * dt));
      /* a row that runs away from the hand needs its own yarn to get there, so it goes like a zip; a row that comes back goes stitch by stitch */
      let left = front < total ? 300 * dt : 0;
      for (let k = 0; k < 16 && left > 0; k++) {
        const short = reach() - spare();
        if (short <= 0) break;
        const n = clamp(short / GIVE, 0.02, left);
        release(n); left -= n;
      }
      D = reach(); free = spare(); if (D > free * 1.03) { const q = free * 1.03 / D; hand.x = anchor[0] + (hand.x - anchor[0]) * q; hand.y = anchor[1] + (hand.y - anchor[1]) * q; }
    } else { hand.taut = 0; hand.z = damp(hand.z, 0, 12, dt); }
    if (front >= total && !ball.on && !back) { ball.wait += dt; if (ball.wait > 0.45) { drop(); hand.ghost = false; haul = 0; if (!BD) wind(); Object.assign(ball, { on: true, w: 0, t: 0, x: X[0], y: Y[0], vx: 0, vy: 0, wait: 0, held: false, rush: false, join: 0 }); } }
    if (back) { back += dt; const v = Math.min(intro ? 520 : 400, (intro ? 160 : 40) + back * back * 900) * (intro && P.down ? 3 : 1), was = Math.floor(front); front = Math.max(0, front - v * dt); ticks(was - Math.floor(front), -1); if (front === 0) { back = 0; intro = false; } }
    /* the cloth leans after the pull, and springs back when you let go of it */
    if (tug.on) { const p = place(P.x, P.y, 0.5), l = local(p[0], p[1]), dx = l[0] - tug.sx, dy = l[1] - tug.sy, n = Math.hypot(dx, dy), k = n > 0 ? 2.6 * Math.tanh(n / 5) / n : 0; tug.dx = damp(tug.dx, dx * k, 18, dt); tug.dy = damp(tug.dy, dy * k, 18, dt); tug.vx = tug.vy = 0; } else { const h = Math.min(dt, 1 / 60); tug.vx += (-tug.dx * 210 - tug.vx * 11) * h; tug.vy += (-tug.dy * 210 - tug.vy * 11) * h; tug.dx += tug.vx * h; tug.dy += tug.vy * h; }
    if (!hand.on && front === 0 && !back) for (let i = 0; i < home.length; i++) { const k = 1 - Math.exp(-dt * 4); X[i] = lerp(X[i], home[i][0], k); Y[i] = lerp(Y[i], home[i][1], k); OX[i] = X[i]; OY[i] = Y[i]; }
    const moving = hand.on || tug.on || back || haul || (ball.on && (ball.t < 1 || ball.held || ball.vx || ball.vy)) || (front >= total && !ball.on) || Math.abs(front - f0) > 0 || Math.hypot(tug.dx, tug.dy) > 0.003; still = moving ? 0 : still + dt; const live = first || still < 2.5; if (live) string(dt);

    const sg = Math.sin(ANGLE), cg = Math.cos(ANGLE), al = local(anchor[0], anchor[1]), pl = hand.on ? smooth(0.85, 1, hand.taut) * 0.55 : 0, hd = hand.on ? [hand.x - anchor[0], hand.y - anchor[1]] : [0, 0], hl = Math.hypot(...hd) || 1; pullv[0] = damp(pullv[0], pl * (cg * hd[0] + sg * hd[1]) / hl, 14, dt); pullv[1] = damp(pullv[1], pl * (-sg * hd[0] + cg * hd[1]) / hl, 14, dt);
    const cloth = { uFront: front, uMid: mid, uAng: ANGLE, uRows: rows, uMap: map.tex, uTug: [tug.x, tug.y, 26, 0], uTugV: [tug.dx, tug.dy, 0, 0], uPull: [al[0], al[1], pullv[0], pullv[1]], uRope: ropeTex, uQ: TAIL + front, uN: m + 1 }, nR = Math.ceil(TAIL + front) + 1, nS = total;
    if (live) {
      gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); gl.bindFramebuffer(gl.FRAMEBUFFER, tall.fb); gl.viewport(0, 0, tall.w, tall.h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); const top = ortho(ext[0], ext[1], -20, 20);
      draw(knitH, rough, nS, { ...cloth, uVP: top, uFat: 1, uFlat: 1 }); draw(ropeH, rough, nR, { ...cloth, uVP: top, uFat: 1, uFlat: 1 }); gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
      const px = 1 / (2 * ext[0]); pass(gl, gauss, { uT: tall, uDir: [0.075 * px, 0], uSize: [512, 512] }, near[0]); pass(gl, gauss, { uT: near[0], uDir: [0, 0.075 * px], uSize: [512, 512] }, near[1]); pass(gl, gauss, { uT: near[1], uDir: [0.42 * px, 0], uSize: [192, 192] }, far[0]); pass(gl, gauss, { uT: far[0], uDir: [0, 0.42 * px], uSize: [192, 192] }, far[1]);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.bindFramebuffer(gl.FRAMEBUFFER, sfb); gl.viewport(0, 0, SM, SM); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); draw(knitS, rough, nS, { ...cloth, uVP: LVP, uFat: 0.96, uFlat: 1 }); draw(ropeS, rough, nR, { ...cloth, uVP: LVP, uFat: 0.96, uFlat: 1 }); gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, depth); const sw = calm() ? 0 : 1, light = { uShadow: { target: gl.TEXTURE_2D, tex: depth }, uH1: near[1], uH2: far[1], uLVP: LVP, uExt: ext, uLs: ls, uSwing: [Math.sin(t * 0.55) * 0.006 * sw + Math.sin(t * 0.21) * 0.008 * sw, Math.sin(t * 0.43 + 1) * 0.006 * sw], uEye: cam.e, uTaps: stage.scale < 0.8 ? 7 : 14, uWin: [win[0], win[1], win[2], 1], ...tex };
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); gl.clearColor(0.9, 0.86, 0.8, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); light.uWin[3] = 1 / gl.drawingBufferHeight; light.uWide = Math.min(1 / gl.drawingBufferHeight, 1.6 / gl.drawingBufferWidth);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); draw(knit, fine, nS, { ...cloth, ...light, uVP: VP, uFat: 1, uFlat: 1 }); draw(rope, fine, nR, { ...cloth, ...light, uVP: VP, uFat: 1, uFlat: 1 });
    table.use().set({ ...light, uVP: VP }); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); draw(knitF, flat, nS, { ...cloth, ...light, uVP: VP, uFat: 2.1, uFlat: 0, uHaze: 0.85 }); draw(ropeF, flat, nR, { ...cloth, ...light, uVP: VP, uFat: 2.3, uFlat: 0, uHaze: 0.95 }); gl.depthMask(true); gl.disable(gl.BLEND);
    knitB.disabled = !(front > 0) || !!back; pullB.disabled = front >= total || !!back; stage.canvas.style.cursor = hand.on || tug.on || ball.held ? 'grabbing' : 'grab'; first = false;
  });
  window.__ready = true;
  window.__room = { hand, ball, get front() { return front; }, set front(v) { release(v - front); still = 0; }, get trace() { return [stage.t.toFixed(2), front.toFixed(1), m, hand.on, hand.g.toFixed(1), hand.taut.toFixed(2), hand.x.toFixed(1), hand.y.toFixed(1), back.toFixed(2)].join(' '); }, X, Y, Z, project };
});
