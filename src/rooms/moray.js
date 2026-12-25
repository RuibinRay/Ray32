/*
 * MORAY: barrier-grid animation. Six drawings are cut into strips and printed as one plate. A striped sheet lies on top
 * and lets one strip in six through, so you only ever see one drawing. Slide the sheet by one strip and you see the next.
 * Everything is counted in whole device pixels: a strip is U pixels wide, the sheet repeats every 6 U.
 */
import { Stage, calm } from '../engine/stage.js';
import { room, start, el } from '../engine/frame.js';
import { context, Program, pass, texture, target, warm } from '../engine/gl.js';
import { clamp, lerp, damp, ease, smooth, mod, noise, Spring, TAU } from '../engine/math.js';
import { GLYPHS } from '../glyphs.js';
import { Cat } from '../engine/cat.js';

const N = 6;
/* print one drawing into its own strips */
const SLICE = `uniform sampler2D uPic; uniform float uU, uPhase; uniform vec2 uRes; void main(){ if (mod(floor(gl_FragCoord.x / uU), 6.) != uPhase) discard; o = vec4(smoothstep(.35, .65, texelFetch(uPic, ivec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y), 0).r)); }`;
/* the plate, and the sheet on top of it. Lying flat the sheet is exact to the pixel; only when it is lifted and turned are its edges softened */
const LOOK = `uniform sampler2D uPlate; uniform vec2 uRes; uniform float uU, uOff, uLift, uAng, uEdge, uSlit; void main(){ vec2 f = gl_FragCoord.xy; float p = texelFetch(uPlate, ivec2(f), 0).r; float W = uU * 6.;
  if (uAng == 0. && uLift <= 0.) { o = vec4(vec3(p * step(mod(floor(f.x) - uOff, W), uSlit - .5)), 1.); return; }
  float c = cos(uAng), s = sin(uAng); vec2 q = f - vec2(uRes.x * .86, uLift + uRes.y * .1); q = vec2(c * q.x + s * q.y, -s * q.x + c * q.y); float y = q.y + uRes.y * .1; float x = q.x + uRes.x * .86 - uOff, m = mod(x - uSlit * .5 + W * .5, W) - W * .5; float open = clamp(uSlit * .5 - abs(m) + .5, 0., 1.), on = clamp(y + .5, 0., 1.), rim = clamp(y - uEdge * 3. + .5, 0., 1.) * clamp(uEdge * 4. - y + .5, 0., 1.);
  open = mix(1., open, clamp(y - uEdge * 7. + .5, 0., 1.)); o = vec4(vec3(mix(p, max(p * open, rim), on)), 1.); }`;

/* ---------------------------------------------------------------- six drawings each. White on black, t runs 0 to 1 and joins up */
const blob = (g, pts) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill(); };
const ball = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };

function eel(g, t, f) {
  const { w, h, K, tall, bare } = f, phi = t * TAU;
  /* from tail to head, and how it swings */
  const T = tall ? [w * .66, h - 232] : [bare ? w * .03 : w * .045, h * (bare ? .50 : .47)], D = tall ? [w * .47, 330] : [w * (bare ? .735 : .745), h * (bare ? .46 : .43)], L = Math.hypot(D[0] - T[0], D[1] - T[1]), d = [(D[0] - T[0]) / L, (D[1] - T[1]) / L], n = [-d[1], d[0]];
  const W = (tall ? 46 : bare ? 116 : 100) * K, A = (tall ? 92 : bare ? 176 : 176) * K, waves = tall ? 1.18 : 1.24, C = [], M = 260;
  if (tall) { const top = 246, low = h - 236, mid = w * .5, span = w * .325; for (let i = 0; i <= M; i++) { const s = i / M, y = lerp(low, top, smooth(0, 1, s) * .35 + s * .65), a = Math.PI * (.12 + 2.32 * s), sway = 13 * Math.sin(TAU * 1.5 * s + phi) * (1 - .75 * s); C.push([mid - Math.cos(a) * span * lerp(.92, 1, s) + sway * .55, y - Math.sin(a * 2) * 20 + sway]); } } else for (let i = 0; i <= M; i++) { const s = i / M, a = A * (1 - .72 * s ** 1.7) * smooth(-.25, .2, s), y = a * Math.sin(TAU * waves * s + 2.2) + A * .30 * (1 - .8 * s ** 2) * Math.sin(TAU * waves * 1.6 * s + phi); C.push([T[0] + d[0] * L * s + n[0] * y, T[1] + d[1] * L * s + n[1] * y]); }
  const arc = [0]; for (let i = 1; i <= M; i++) arc.push(arc[i - 1] + Math.hypot(C[i][0] - C[i - 1][0], C[i][1] - C[i - 1][1])); const all = arc[M];
  const kk = C.map((c, i) => { const a = C[Math.max(0, i - 3)], b = C[Math.min(M, i + 3)], x1 = c[0] - a[0], y1 = c[1] - a[1], x2 = b[0] - c[0], y2 = b[1] - c[1], l = Math.hypot(x1, y1) + Math.hypot(x2, y2); return i < 3 || i > M - 3 ? 0 : 2 * Math.atan2(x1 * y2 - y1 * x2, x1 * x2 + y1 * y2) / l; });
  const at = (a) => { a = clamp(a, 0, all - .01); let lo = 0, hi = M; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (arc[m] > a) hi = m; else lo = m; } const k = (a - arc[lo]) / (arc[hi] - arc[lo]), i0 = Math.max(0, lo - 2), i1 = Math.min(M, hi + 2), tx = C[i1][0] - C[i0][0], ty = C[i1][1] - C[i0][1], l = Math.hypot(tx, ty); return [lerp(C[lo][0], C[hi][0], k), lerp(C[lo][1], C[hi][1], k), tx / l, ty / l, lerp(kk[lo], kk[hi], k)]; }, tuck = (off, k) => { const x = off * k; return x <= 0 ? off : off * .97 / (1 + x ** 6) ** (1 / 6); };
  const half = (a) => { const s = a / all; return W * (1 - (1 - smooth(-.02, .62, s)) ** 1.5 * .97) * (1 + .07 * smooth(.7, .95, s)); };
  /* the fin along its back and under its tail: rays */
  const back = -1; g.fillStyle = '#fff'; const fin = (side, from, to, high) => { const step = (tall ? 13 : 21) * K, sh = mod(t, 1) * step; for (let a = from * all + sh; a < to * all; a += step) { const q0 = step * .267, e = smooth(from * all, from * all + 90 * K, a) * (1 - smooth(to * all - 150 * K, to * all, a)), H0 = high * e * (.86 + .14 * Math.sin(a / (31 * K) + phi)); if (H0 < 3) continue; let H = H0; const p = at(a), q = at(a - H * .62), r = half(a) + 5 * K, room = 1 - smooth(.42, .74, (r + H) * p[4] * side); if (room < .3) continue; H *= room; const o = (c, k, dx) => [c[0] - c[3] * side * k + c[2] * dx, c[1] + c[2] * side * k + c[3] * dx]; blob(g, [o(p, r, -q0), o(p, r, q0), o(q, r + H, q0 * 1.1), o(q, r + H, -q0)]); } };
  fin(back, .06, .985, (tall ? 19 : 44) * K); fin(-back, .05, tall ? .42 : .56, (tall ? 13 : 30) * K);
  /* chevrons, pointing where it is going, sliding back one step per turn */
  const step = (tall ? 38 : 62) * K, steps = 15; for (let a = -step * 3 + (1 - mod(t, 1)) * step; a < all + step * 2; a += step) {
    const one = [], two = []; for (let i = 0; i <= steps; i++) { const v = i / steps * 2 - 1, av = Math.abs(v), lightv = v * back; const duty = lerp(.30, .70, smooth(-1.1, .9, lightv + .25 * (1 - av))) * (1 - .25 * av ** 6), lag = -1.18 * half(clamp(a, 0, all)) * av ** 1.12, e0 = a + lag - step * duty / 2, e1 = a + lag + step * duty / 2; if (e1 < 2) { continue; } const hd = all - 14 * K; const pt = (z) => { const c = Math.min(Math.max(z, 1), hd), p = at(c), r = tuck(half(c) * v, p[4]); return [p[0] - p[3] * r, p[1] + p[2] * r]; }; one.push(pt(e0)); two.push(pt(e1)); }
    if (one.length > 2) blob(g, one.concat(two.reverse())); }
  /* the head */
  const p = at(all - 1), look = tall ? Math.atan2(p[3] * .5, p[2]) : Math.atan2(lerp(p[3], d[1], .55), lerp(p[2], d[0], .55)), gape = .5 + .5 * Math.sin(phi - .6), S = W / 100, flip = 1; g.save(); g.translate(p[0], p[1]); g.rotate(look); g.scale(S, S * flip);
  const jaw = lerp(.10, .36, gape); g.fillStyle = '#000'; g.beginPath(); g.ellipse(-22, 0, 34, 107, 0, 0, TAU); g.fill();
  /* lower jaw swings, upper jaw lifts a little */
  g.save(); g.translate(56, 20); g.rotate(jaw); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-74, -18); g.bezierCurveTo(-74, 58, -46, 88, 0, 84); g.bezierCurveTo(70, 78, 140, 52, 170, 22); g.bezierCurveTo(180, 8, 170, -4, 152, -4); g.bezierCurveTo(100, 8, 40, 6, 0, -8); g.closePath(); g.fill(); for (let i = 0; i < 6; i++) { const x = 40 + i * 21, k = 18 + (i % 2) * 9; g.beginPath(); g.moveTo(x - 9, 6); g.lineTo(x + 5, -k); g.lineTo(x + 11, 4); g.closePath(); g.fill(); } g.restore();
  g.save(); g.translate(40, 14); g.rotate(-jaw * .30); g.translate(-40, -14); g.fillStyle = '#000'; g.beginPath(); g.moveTo(44, 22); g.lineTo(150, 40); g.lineTo(210, 0); g.lineTo(60, -20); g.closePath(); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-18, 40); g.bezierCurveTo(-30, -20, -28, -80, -6, -104); g.bezierCurveTo(50, -122, 112, -98, 158, -66); g.bezierCurveTo(196, -52, 232, -46, 246, -24); g.bezierCurveTo(254, -8, 240, 4, 222, 4); g.bezierCurveTo(170, 6, 110, 14, 58, 22); g.bezierCurveTo(30, 44, 0, 60, -18, 40); g.closePath(); g.fill();
  for (let i = 0; i < 7; i++) { const x = 92 + i * 21, k = 20 + (i % 2) * 10; g.beginPath(); g.moveTo(x - 10, 6); g.lineTo(x + 1, 8 + k); g.lineTo(x + 10, 3); g.closePath(); g.fill(); }
  g.fillStyle = '#000'; ball(g, 128, -46, 27); g.fillStyle = '#fff'; ball(g, 120, -55, 10); g.fillStyle = '#000'; g.beginPath(); g.ellipse(226, -26, 11, 7, -.3, 0, TAU); g.fill();
  /* folds behind the eye, the gill */
  g.lineCap = 'round'; g.strokeStyle = '#000'; g.lineWidth = 11; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(150, -30, 74 + i * 29, 2.55 - i * .05, 3.85 - i * .12); g.stroke(); } g.restore(); g.restore();
  /* bubbles, rising past it */
  g.fillStyle = '#fff'; const B = tall ? [[.92, 12, 0], [.08, 9, .4], [.88, 6, .7]] : [[.956, 20, 0], [.975, 10, .35], [.944, 8, .62], [.40, 13, .2], [.62, 9, .55]]; for (const [x, r, o] of B) for (let k = 0; k < 4; k++) { const gap = h / 3.2, y = h * 1.1 - ((t + o) * gap + k * gap), X = x * w + Math.sin((y / h) * 9 + o * 7) * 16 * K; if (!tall && x < .7 && y > h * .22) continue; if (y < (tall ? 168 : 76) && !bare) continue; if (y > h - (bare ? 0 : tall ? 212 : 130)) continue; ball(g, X, y, r * K); g.fillStyle = '#000'; ball(g, X - r * .28 * K, y - r * .28 * K, r * .42 * K); g.fillStyle = '#fff'; }
}

/* a cat at a gallop, borrowed from the last room but one. Stripes on it, since this is that kind of room */
function runner() {
  const c = new Cat({ scale: 1 }); c.speed = 520; for (let i = 0; i < 240; i++) c.update(1 / 60); const v0 = c.phase; void v0;
  return function cat(g, t, f) {
    const { w, h, K, tall, bare, foot } = f, S = (tall ? 1.26 : bare ? 2.7 : 2.55) * K, ox = w * (tall ? .53 : .475), oy = h * (tall ? .56 : bare ? .80 : .70); c.phase = mod(t, 1); c.t = t * .001; c.build(1, 1, 0, 0);
    const P = (i, B) => [ox + (B ? c.B : c.A)[i * 4] * S, oy - (B ? c.B : c.A)[i * 4 + 1] * S, (B ? c.B : c.A)[i * 4 + 2] * S]; const cone = (i) => { const [ax, ay, ar] = P(i), [bx, by, br] = P(i, true), a = Math.atan2(by - ay, bx - ax); ball(g, ax, ay, ar); ball(g, bx, by, br); blob(g, [[ax - Math.sin(a) * ar, ay + Math.cos(a) * ar], [ax + Math.sin(a) * ar, ay - Math.cos(a) * ar], [bx + Math.sin(a) * br, by - Math.cos(a) * br], [bx - Math.sin(a) * br, by + Math.cos(a) * br]]); };
    const far = [11, 12, 13, 14, 15, 16, 17, 18], near = []; for (let i = 0; i < c.n; i++) if (!far.includes(i)) near.push(i);
    /* far legs: only an outline of light */
    g.fillStyle = '#fff'; far.forEach(cone); g.fillStyle = '#000'; for (const i of far) { const A = c.A, B = c.B, k = 5.4 / S * K; A[i * 4 + 2] = Math.max(.5, A[i * 4 + 2] - k); B[i * 4 + 2] = Math.max(.5, B[i * 4 + 2] - k); cone(i); }
    g.fillStyle = '#000'; for (const i of near) { c.A[i * 4 + 2] += 3; c.B[i * 4 + 2] += 3; cone(i); c.A[i * 4 + 2] -= 3; c.B[i * 4 + 2] -= 3; } g.fillStyle = '#fff'; near.forEach(cone);
    /* bands all the way round, each following the bend of the spine */
    g.fillStyle = '#000'; const spine = [P(0), P(0, true), P(1, true), P(2, true)]; const sp = (u) => { const x = u * 3, i = clamp(Math.floor(x), 0, 2), k = x - i, a = spine[i], b = spine[i + 1]; return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], clamp(k))]; };
    for (let i = 0; i < 10; i++) { const u = -.15 + i * .125, a = sp(u - .03), b = sp(u + .03), an = Math.atan2(b[1] - a[1], b[0] - a[0]), m = sp(u), r = m[2] * 1.28, one = [], two = []; for (let j = 0; j <= 14; j++) { const v = j / 7 - 1, w = (4.6 - 1.9 * v) * S * (1 - .30 * v * v), lag = -11 * S * (v * v - .35), px = m[0] - Math.sin(an) * v * r + Math.cos(an) * lag, py = m[1] + Math.cos(an) * v * r + Math.sin(an) * lag; one.push([px - Math.cos(an) * w, py - Math.sin(an) * w]); two.push([px + Math.cos(an) * w, py + Math.sin(an) * w]); } blob(g, one.concat(two.reverse())); }
    /* rings on the near legs */
    for (const i of [20, 21, 24, 25]) { const a = P(i), b = P(i, true), l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 12 * S) continue; const ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l; for (let d = 9 * S; d < l - 3 * S; d += 11.5 * S) { const R = lerp(a[2], b[2], d / l) * 1.3, e = 2.5 * S; blob(g, [[a[0] + ux * d - uy * R, a[1] + uy * d + ux * R], [a[0] + ux * (d + e * .7) , a[1] + uy * (d + e * .7)], [a[0] + ux * d + uy * R, a[1] + uy * d - ux * R], [a[0] + ux * (d + e * 2) + uy * R, a[1] + uy * (d + e * 2) - ux * R], [a[0] + ux * (d + e * 2.7), a[1] + uy * (d + e * 2.7)], [a[0] + ux * (d + e * 2) - uy * R, a[1] + uy * (d + e * 2) + ux * R]]); } }
    for (let i = c.n - 8; i < c.n; i += 2) { const a = P(i), b = P(i, true), an = Math.atan2(b[1] - a[1], b[0] - a[0]), q = 7.5 * S; blob(g, [[a[0] - Math.sin(an) * q, a[1] + Math.cos(an) * q], [a[0] + Math.sin(an) * q, a[1] - Math.cos(an) * q], [lerp(a[0], b[0], .55) + Math.sin(an) * q, lerp(a[1], b[1], .55) - Math.cos(an) * q], [lerp(a[0], b[0], .55) - Math.sin(an) * q, lerp(a[1], b[1], .55) + Math.cos(an) * q]]); }
    const e = [ox + c.E[0] * S, oy - c.E[1] * S]; ball(g, e[0], e[1], 5.6 * S); g.fillStyle = '#fff'; ball(g, e[0] + 1.2 * S, e[1] - 1.4 * S, 2.1 * S);
    /* the ground goes by. In a low window its four lines move closer together: the last one ends above the next link */
    const gy = oy + 9 * K, G = (tall ? 78 : 150) * K, q = tall || bare || h <= 480 ? 1 : Math.min(1, (foot - gy) / (146.2 * K)); for (let j = 0; j < 4; j++) { const y = gy + (14 + j * j * 13) * K * q, len = G * (.34 + j * .16), th = (5 + j * 3.4) * K * q, x0 = !tall && !bare && y > h - 270 ? 500 : 0; if (!bare && (tall ? y > h - 212 : y + th > foot + .5)) break; for (let x = -G * 2 - mod(t, 1) * G * (1) + (j % 2) * G * .5; x < w + G; x += G) { const a = Math.max(x, x0), b = x + len; if (b > a) g.fillRect(a, y, b - a, th); } }
  };
}

/* three-sided signs, like the ones that change over the motorway. A third of a turn and they are back where they were */
function letters(g, t, f) {
  const { w, h, K, tall, bare } = f, cy = h * (tall ? .43 : bare ? .5 : .435), H = (tall ? 178 : bare ? 440 : 420) * K * (tall ? 1.1 : 1), pw = tall ? w * .305 : H * .82, gap = pw * 1.055, cx = w / 2; 'RAY'.split('').forEach((ch, i) => {
    const x0 = cx + (i - 1) * gap, G = GLYPHS[ch], P = new Path2D(G.d), R = pw / 2 / Math.tan(Math.PI / 3), turn = (mod(t + .12 - i * .16, 1)) * TAU / 3;
    for (let s = -1; s <= 1; s++) { const a = turn + s * TAU / 3 - 0, c = Math.cos(a); if (c < .02) continue; const mid = x0 + Math.sin(a) * R, half = pw / 2 * c; g.save(); g.beginPath(); g.rect(mid - half, cy - H / 2 - 6 * K, half * 2, H + 12 * K); g.clip();
      /* the more a face turns away, the thinner its light */
      const lit = c > .985 ? 1 : lerp(.12, .92, smooth(.05, 1, Math.cos(a - .5))), pitch = 17 * K; g.fillStyle = '#fff'; g.fillRect(mid - half, cy - H / 2, half * 2, 5 * K); g.fillRect(mid - half, cy + H / 2 - 5 * K, half * 2, 5 * K); g.save(); g.translate(mid, cy); g.scale(c, 1); const k = H * .80 / 100, kx = Math.min(k, pw * .84 / G.w); g.scale(kx, k); g.translate(-G.w / 2, -50); g.clip(P); g.setTransform(f.pr, 0, 0, f.pr, 0, 0); for (let y = cy - H / 2; y < cy + H / 2; y += pitch) g.fillRect(mid - half, y + pitch * (1 - lit) / 2, half * 2, pitch * lit + (lit > .99 ? 1 : 0)); g.restore();
      g.fillStyle = '#fff'; const ed = 4.5 * K; g.fillRect(mid - half, cy - H / 2, ed, H); g.fillRect(mid + half - ed, cy - H / 2, ed, H); g.restore(); }
  });
}

/* a ray from above, wings rolling from the front to the back */
function manta(g, t, f) {
  const { w, h, K, tall, bare } = f, phi = t * TAU, cx = w * (tall ? .5 : .51), cy = h * (tall ? .45 : bare ? .50 : .485), S = tall ? w * .47 : Math.min(w * .40, h * (bare ? .72 : .56)), n = tall ? 13 : 17; const roll = (r, c) => Math.sin(phi - r * 2.1 - c * 1.5 * (1 - r ** 3)) * r ** 1.55;
  const Q = (side, r, c) => { const lead = -.40 + .52 * r ** 1.35, trail = .44 - .30 * r ** .8 - .02 * r, y = lerp(lead, trail, c), z = roll(r, c); return [cx + side * S * (r * (1 - .13 * Math.abs(z) * r) * (1 - .04 * c)), cy + S * (y * .86 - z * .30)]; };
  g.fillStyle = '#fff'; for (const side of [1, -1]) for (let i = 0; i < n; i++) { const c0 = i / n, one = [], two = []; for (let j = 0; j <= 40; j++) { const r = j / 40, z = Math.cos(phi - r * 2.1 - c0 * 1.5 * (1 - r ** 3)) * r, duty = clamp(.52 + .34 * z * 1 - .10 * r, .16, .84), c1 = c0 + duty / n; if (lerp(.0, 1, c0) > 1) break; one.push(Q(side, r, c0)); two.push(Q(side, r, c1)); } blob(g, one.concat(two.reverse())); }
  /* the body on top: broad shoulders, a wide mouth, two horns rolled forward */
  const B = (k, o) => { const X = (v) => cx + S * v * k, Y = (v) => cy + S * (v * k + o); g.beginPath(); g.moveTo(X(-.150), Y(-.415)); g.bezierCurveTo(X(-.07), Y(-.352), X(.07), Y(-.352), X(.150), Y(-.415)); g.bezierCurveTo(X(.215), Y(-.30), X(.225), Y(-.06), X(.135), Y(.14)); g.bezierCurveTo(X(.085), Y(.27), X(.03), Y(.40), X(0), Y(.46)); g.bezierCurveTo(X(-.03), Y(.40), X(-.085), Y(.27), X(-.135), Y(.14)); g.bezierCurveTo(X(-.225), Y(-.06), X(-.215), Y(-.30), X(-.150), Y(-.415)); g.closePath(); g.fill(); };
  const horn = (side, k) => { const X = (v) => cx + side * S * (.150 + (v - .150) * k), Y = (v) => cy + S * (-.44 + (v + .44) * k), curl = .012 * Math.sin(phi); g.beginPath(); g.moveTo(X(.196), Y(-.36)); g.bezierCurveTo(X(.232), Y(-.47), X(.215), Y(-.565), X(.128 + curl), Y(-.602)); g.bezierCurveTo(X(.158 + curl), Y(-.54), X(.145), Y(-.47), X(.100), Y(-.385)); g.closePath(); g.fill(); };
  g.fillStyle = '#000'; B(1.12, .012); horn(1, 1.18); horn(-1, 1.18); g.fillStyle = '#fff'; B(1, 0); horn(1, 1); horn(-1, 1); g.fillStyle = '#000';
  for (const side of [1, -1]) { for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(cx + side * S * (.088 - i * .006), cy - S * (.145 - i * .046), S * .044, S * .0085, side * .42, 0, TAU); g.fill(); } ball(g, cx + side * S * .150, cy - S * .318, S * .024); g.fillStyle = '#fff'; ball(g, cx + side * S * .144, cy - S * .325, S * .009); g.fillStyle = '#000'; }
  /* bands on its back, sliding towards the tail */
  for (let i = 0; i < 6; i++) { const y = lerp(.10, .45, (i + mod(t, 1)) / 6), k = Math.sin(clamp((y - .10) / .35) * Math.PI) ** .5; g.lineWidth = S * .013 * k; if (k < .1) continue; g.strokeStyle = '#000'; const hw = lerp(.076, .010, (y - .10) / .35); g.beginPath(); g.moveTo(cx - S * hw, cy + S * (y - .035)); g.quadraticCurveTo(cx, cy + S * (y + .035), cx + S * hw, cy + S * (y - .035)); g.stroke(); }
  /* the tail */
  g.strokeStyle = '#fff'; g.lineCap = 'round'; for (let i = 0; i < 26; i++) { const a = i / 26, b = (i + .62) / 26, X = (u) => cx + Math.sin(phi - u * 5) * S * .075 * u, Y = (u) => cy + S * (.45 + u * (tall ? .46 : .20)); g.lineWidth = S * .034 * (1 - a * .72); g.beginPath(); g.moveTo(X(a), Y(a)); g.lineTo(X(b), Y(b)); g.stroke(); }
}

/* an eye that breathes: the rings grow outwards by one step a turn */
function eye(g, t, f) {
  const { w, h, K, tall, bare } = f, phi = t * TAU, cx = w / 2, cy = h * (tall ? .45 : bare ? .52 : .475), A = tall ? w * .47 : Math.min(w * .40, h * .59), open = 1 + .09 * Math.sin(phi), Bt = A * .50 * open, Bb = A * .47 * open;
  const almond = (k, up = 1) => { g.beginPath(); g.moveTo(cx - A * k, cy + A * .035); g.bezierCurveTo(cx - A * .52 * k, cy - Bt * 1.32 * k * up, cx + A * .46 * k, cy - Bt * 1.32 * k * up, cx + A * k, cy - A * .035); g.bezierCurveTo(cx + A * .50 * k, cy + Bb * 1.30 * k, cx - A * .46 * k, cy + Bb * 1.30 * k, cx - A * k, cy + A * .035); g.closePath(); };
  /* lashes are rays */
  g.fillStyle = '#fff'; for (let i = 0; i < 31; i++) { const u = (i + .5) / 31, an = lerp(-2.86, -.28, u), l = A * lerp(.13, .20, Math.sin(u * Math.PI)) * (1 + .12 * Math.sin(phi - u * 6)), bx = cx + Math.cos(an) * A * 1.0 * (1 - .10 * Math.sin(u * Math.PI)), by = cy + Math.sin(an) * Bt * 1.10 + A * .02, a2 = an + (u - .5) * -.25; const c = Math.cos(a2), s = Math.sin(a2), q = A * .0165; blob(g, [[bx - s * q, by + c * q], [bx + c * l, by + s * l], [bx + s * q, by - c * q]]); }
  g.fillStyle = '#fff'; almond(1.0); g.fill(); g.fillStyle = '#000'; almond(.955); g.fill(); g.save(); almond(.955); g.clip();
  /* white of the eye: rings that travel */
  const pu = A * (.140 + .035 * Math.sin(phi)), ir = A * .372, step = A * .074; g.fillStyle = '#fff'; for (let i = 16; i >= 0; i--) { const r = ir + (i + mod(t, 1)) * step; g.fillStyle = '#fff'; ball(g, cx, cy, r + step * .30); g.fillStyle = '#000'; ball(g, cx, cy, r - step * .16); }
  g.fillStyle = '#000'; ball(g, cx, cy, ir + step * .32); g.fillStyle = '#fff'; ball(g, cx, cy, ir); g.fillStyle = '#000';
  /* the iris: petals that turn */
  const m = 24; for (let ring = 0; ring < 3; ring++) { const r0 = lerp(pu, ir, ring / 3), r1 = lerp(pu, ir, (ring + 1) / 3), tw = (ring % 2 ? -1 : 1) * t * TAU / m; for (let i = 0; i < m; i++) { const a = (i + (ring % 2) * .5) / m * TAU + tw, q = TAU / m * .27, s = (ring % 2 ? -1 : 1) * .10; blob(g, [[cx + Math.cos(a - q) * r0, cy + Math.sin(a - q) * r0], [cx + Math.cos(a + q) * r0, cy + Math.sin(a + q) * r0], [cx + Math.cos(a + q + s) * r1, cy + Math.sin(a + q + s) * r1], [cx + Math.cos(a - q + s) * r1, cy + Math.sin(a - q + s) * r1]]); } }
  g.fillStyle = '#000'; ball(g, cx, cy, pu * 1.05); g.fillStyle = '#fff'; ball(g, cx - pu * .38, cy - pu * .42, pu * .30); g.restore();
}

/* ---------------------------------------------------------------- the room */
start(async () => {
  window.__ready = false; const { ui, sound, hint } = room(), bare = document.documentElement.classList.contains('clean');
  const stage = new Stage({ dpr: 4, budget: 40, adaptive: false }); stage.external = true; const cv = stage.canvas, gl = context(cv, { preserveDrawingBuffer: false }), P = stage.pointer; cv.style.pointerEvents = 'none'; /* a tap on the empty page is not yet a visitor's hand */ cv.setAttribute('aria-label', 'A striped sheet on a printed plate. Sliding the sheet makes the drawing underneath move.');
  const slice = new Program(gl, SLICE), show = new Program(gl, LOOK), PLATES = [['Eel', eel], ['Cat', runner()], ['Letters', letters], ['Ray', manta], ['Eye', eye]]; await warm();
  const S = { w: 0, h: 0, W: 0, H: 0, U: 3, off: 0, vel: 0, want: 0, plate: 0, next: 0, building: -1, x: 0, hand: 0 }, lift = new Spring(0, { stiffness: 60, damping: .95 }), pic = document.createElement('canvas'), g = pic.getContext('2d', { willReadFrequently: false }); let tex = null, plate = null;

  /* whole device pixels, whatever the zoom. due: the exact size, taken over right before the next picture */
  let due = null;
  const size = (W, H) => { if (S.W === W && S.H === H) return; const w = stage.w, h = stage.h, tall = w / h < .8, pr = W / w, link = document.querySelector('.next')?.getBoundingClientRect(); Object.assign(S, { w, h, W, H, tall, pr, foot: (link?.height ? link.top : h - 97) - 8 }); cv.width = W; cv.height = H; S.U = Math.max(1, Math.round((tall ? .67 : 1) * pr)); plate?.free(); plate = target(gl, W, H, { format: 'r8', filter: gl.NEAREST }); pic.width = W; pic.height = H; if (tex) gl.deleteTexture(tex.tex); tex = null; for (let i = 0; i < N; i++) print(i); };
  function print(i) {
    const { w, h, tall, pr } = S, K = tall ? w / 390 : Math.min(h / 900, w / 1440 * 1.12) * (bare ? 1.0 : 1); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, S.W, S.H); g.setTransform(pr, 0, 0, pr, 0, 0); PLATES[S.plate][1](g, i / N, { w, h, K, tall, bare, pr, foot: S.foot });
    if (!tex) tex = texture(gl, pic, { filter: gl.NEAREST }); else tex.update(pic); pass(gl, slice, { uPic: tex, uU: S.U, uPhase: i, uRes: [S.W, S.H - 1] }, plate);
  }
  try { new ResizeObserver((e) => { const b = e[0].devicePixelContentBoxSize?.[0]; const d = window.devicePixelRatio || 1; if (b && Math.abs(b.inlineSize - innerWidth * d) < 3) due = [b.inlineSize, b.blockSize]; }).observe(cv, { box: 'device-pixel-content-box' }); } catch { /* older browsers get the rounded size */ }
  stage.onResize((w, h) => { const d = window.devicePixelRatio || 1; size(Math.round(w * d), Math.round(h * d)); });

  /* controls */
  let clock = 0, stay = 12; /* a tap on a key takes over, and the sheet stays where it was */ const hands = () => { if (P.auto && P.idle > 0 && stage._raw) Object.assign(stage._raw, { x: P.x, y: P.y }); P.user = true; P.idle = 0; };
  const chips = PLATES.map(([name], i) => el('button', { type: 'button', className: 'chip', ariaPressed: 'false', onclick: () => pick(i) }, name)), up = el('button', { type: 'button', className: 'btn lift', onclick: () => raise(lift.to < .5) }, 'Lift the sheet');
  ui.className = 'dock moray-dock'; ui.append(el('div', { className: 'set', role: 'group', 'aria-label': 'Plate' }, chips), up);
  const mark = () => { chips.forEach((b, i) => b.setAttribute('aria-pressed', i === S.next)); up.textContent = lift.to > .5 ? 'Lay it back' : 'Lift the sheet'; };
  function raise(on, quiet) { lift.to = on ? 1 : 0; if (!quiet) { S.hand = on ? 12 : 0; S.peek = false; sound.noise({ f: on ? 900 : 1800, to: on ? 2600 : 500, d: .28, g: .07, q: .6 }); hint(on ? 'Six drawings, cut in strips and shuffled.' : 'Slide the striped sheet.'); } mark(); }
  function pick(i, quiet) { if (i === S.next && S.building < 0) return; S.next = i; S.swap = true; S.held = lift.to > .5 && !S.flip; S.flip = true; S.quiet = quiet; lift.to = 1; clock = 0; stay = quiet ? 12 : 26; if (!quiet) sound.noise({ f: 900, to: 2600, d: .2, g: .07, q: .6 }); mark(); }
  addEventListener('keydown', (e) => { if (e.target.closest('input,button,a')) return; if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { hands(); S.want += (e.key === 'ArrowRight' ? 1 : -1) * S.U; e.preventDefault(); } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { hands(); raise(e.key === 'ArrowUp'); e.preventDefault(); } });

  stage.auto = (t) => ({ x: S.w / 2, y: S.h / 2, down: false }); let grab = 0, ticks = 0, was = true;
  stage.run((dt, t) => {
    if (due) { size(...due); due = null; }
    const W = S.U * N; if (stage.frame === 2) cv.style.pointerEvents = '';
    if (P.auto) {
      if (!was) { was = true; clock = 0; S.want = S.off; }
      clock += dt; stay -= dt; if (S.hand && !calm() && (S.hand -= dt) <= 0) { S.hand = 0; raise(false, true); hint('Slide the striped sheet.'); } if (!bare && !calm() && stay < 0 && !S.flip && !S.hand) pick((S.next + 1) % PLATES.length, true); if (!calm()) { const c = mod(clock, 12); S.want += dt * W * 1.2; S.off = S.want; /* now and then it shows the trick */ const u = smooth(5.0, 5.35, c) * (1 - smooth(5.9, 6.2, c)); if (!S.flip && !S.hand) { S.show = u > 0; if (u > 0 || S.peek) { lift.to = u > .5 ? .46 : 0; S.peek = lift.to > 0 || lift.x > .02; } } }
    } else {
      if (was) { was = false; if (S.peek) lift.to = 0; S.peek = false; S.want = S.off; }
      const gain = .085 * S.pr; S.want += clamp(P.dx, -400, 400) * gain * (P.down ? 1.6 : 1); S.want = clamp(S.want, S.off - W * 3.2, S.off + W * 3.2);
      const gap = S.want - S.off, v = clamp(gap * 9, -W * 3, W * 3); S.off += Math.abs(gap) < .3 ? 0 : v * dt;
      if (P.pressed) { grab = lift.x; S.y0 = P.y; } if (P.down) { const dy = (S.y0 - P.y) / S.h; if (Math.abs(dy) > .03 || S.drag) { S.drag = true; lift.x = clamp(grab + dy * 1.05, 0, 1.02); lift.to = lift.x; lift.v = 0; } } else if (S.drag) { S.drag = false; raise(lift.x > (grab < .5 ? .22 : .78)); }
      /* a small tick for every strip that goes by */
      const n = Math.floor(S.off / S.U); if (n !== ticks) { ticks = n; if (lift.x < .4) sound.tone({ f: 1500 + mod(n, 6) * 60, to: 900, d: .018, g: .035, type: 'square', lp: 3800 }); }
    }
    if (!S.drag) lift.step(dt);
    if (S.flip && lift.x > .93) { if (S.swap) { S.swap = false; S.plate = S.next; S.building = 0; } if (S.building >= 0) { print(S.building); if (++S.building >= N) { S.building = -1; S.flip = false; if (!S.held) { lift.to = 0; if (!S.quiet) sound.noise({ f: 1800, to: 500, d: .3, g: .07, q: .6 }); } mark(); } } }
    const L = clamp(lift.x, 0, 1.1), flat = L < .0015;
    pass(gl, show, { uPlate: plate, uRes: [S.W, S.H], uU: S.U, uSlit: S.U * 2, uOff: mod(Math.round(S.off), W), uLift: flat ? 0 : L * S.H * 1.06, uAng: flat ? 0 : -.055 * Math.sin(Math.min(1, L) * Math.PI * .5) * (S.tall ? .8 : 1), uEdge: Math.max(1, Math.round(S.pr)) });
  });
  mark(); window.__ready = true;
});
