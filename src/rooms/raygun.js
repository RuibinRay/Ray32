/*
 * RAYGUN: sixty seconds of arcade, printed in four inks on warm paper.
 * The game is drawn on a flat canvas whose red, green and blue are not colours. They say how much teal, orange and mustard
 * ink goes where, and all three together mean black. A shader then prints that picture the old way: four plates, never quite
 * in register, dots wherever an ink is thin, small worn spots in the solids. Every hit knocks the plates further apart.
 */
import { Stage, calm, params, store } from '../engine/stage.js';
import { context, Program, texture, pass, target, GLSL } from '../engine/gl.js';
import { room, start, el } from '../engine/frame.js';
import { layout, GLYPHS } from '../glyphs.js';
import { TAU, clamp, lerp, damp, smooth, rng, ease } from '../engine/math.js';

const WEAR = GLSL.hash + GLSL.noise + `
uniform vec2 uSize; uniform float uPx, uPaper;
float worn(vec2 p){ float n = vnoise(p * .85) * .6 + vnoise(p * 2.3 + 40.) * .4; return smoothstep(.735, .80, n) * .5 + smoothstep(.35, .8, vnoise(p * .021)) * .05; }
void main(){ vec2 p = vec2(gl_FragCoord.x, uSize.y * uPx - gl_FragCoord.y) / uPx; o = uPaper > .5 ? vec4(vnoise(p * vec2(.5, .9)), vnoise(p * .012), 0., 1.) : vec4(worn(p + 7.), worn(p + 90.), worn(p + 170.), worn(p + 260.)); }`;
const PRINT = `
uniform sampler2D uArt, uWear, uSheet; uniform vec2 uSize, uA, uB, uC, uD; uniform float uPx, uPitch; uniform vec4 uQuiet[2], uTitle;
/* inks fade into dots around the words at the top, so that those can always be read */
float quiet(vec2 p, vec4 q, float w){ return smoothstep(3., w, length(max(max(q.xy - p, p - q.zw), 0.))); }
float least(vec3 c){ return min(c.r, min(c.g, c.b)); }
/* a thin ink becomes dots: the darker it should look, the larger they are */
float dots(vec2 p, float a, float d){
  if (d < .004) return 0.; vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * p * 6.28318 / uPitch;
  float f = .5 + .25 * (cos(q.x) + cos(q.y)), w = 1.3 / (uPitch * uPx); return smoothstep(-w, w, d * (1. + 2. * w) - w - 1. + f);
}
void main(){
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uPx - gl_FragCoord.y) / uPx, u = p / uSize; float n = quiet(p, uQuiet[0], 24.) * quiet(p, uQuiet[1], 24.), m = n * quiet(p, uTitle, 24.), l = n * quiet(p, uTitle, 130.); p += uD; u = p / uSize;
  float k = least(texture(uArt, u).rgb); vec3 a = texture(uArt, u + uA / uSize).rgb, b = texture(uArt, u + uB / uSize).rgb, c = texture(uArt, u + uC / uSize).rgb;
  vec2 s = gl_FragCoord.xy / (uSize * uPx), f = texture(uSheet, s).rg - .5; vec4 z = 1. - texture(uWear, s) * vec4(1., 1., 1., .7);
  float teal = dots(p, .26, (a.r - least(a)) * l) * z.r, red = dots(p, 1.31, (b.g - least(b)) * m) * z.g, gold = dots(p, .02, (c.b - least(c)) * n) * z.b, black = dots(p, .785, k * m) * z.a;
  vec3 paper = vec3(.953, .890, .765) * (1. + f.x * .022 + f.y * .02);
  o = vec4(paper * mix(vec3(1.), vec3(.075, .555, .69), teal) * mix(vec3(1.), vec3(.945, .315, .20), red) * mix(vec3(1.), vec3(.995, .785, .20), gold) * mix(vec3(1.), vec3(.115, .10, .115), black), 1.);
}`;

/* inks: teal, orange, mustard */
const C = (t, r, m) => `rgb(${t * 255 | 0},${r * 255 | 0},${m * 255 | 0})`;
const NONE = C(0, 0, 0), T = C(1, 0, 0), R = C(0, 1, 0), M = C(0, 0, 1), K = C(1, 1, 1), SHADE = { [T]: C(1, .42, 0), [R]: C(.40, 1, 0), [M]: C(0, .46, 1), [K]: K, [NONE]: C(.30, 0, 0) };
const KIND = {
  plain: { r: 56, ink: R, pts: 100, pilot: 'one' }, thief: { r: 62, ink: T, pts: 200, pilot: 'three' }, split: { r: 66, ink: M, pts: 150, pilot: 'pair' },
  small: { r: 36, ink: M, pts: 75, pilot: 'one' }, shield: { r: 56, ink: K, pts: 300, pilot: 'cross' }, gold: { r: 34, ink: M, pts: 500, pilot: 'star' },
};
const SPEED = 2300, GAME = 60;

start(() => {
  const { ui, me, sound, hint } = room(), clean = params.has('clean'), stage = new Stage({ budget: 3.4, min: .7 }), cv = stage.canvas, P = stage.pointer, gl = context(cv), print = new Program(gl, PRINT), wear = new Program(gl, WEAR); let rubbed = null, sheet = null; const title = new Float32Array(4), top = new Float32Array(8);
  cv.tabIndex = 0; cv.setAttribute('aria-label', 'An arcade game: a ray gun at the bottom, flying saucers above a farm. Aim with the pointer or the arrow keys, fire with a click or the space bar.');
  const art = document.createElement('canvas'), back = document.createElement('canvas'); let g = art.getContext('2d', { alpha: false }), W = 1, H = 1, px = 1, u = 1, small = false, flat = false, mid = 0, plate = null, r = rng(11), land = 0;
  /* on a flat screen the first cow grazes to the right of the title */
  const field = (c) => (flat ? Math.max(c.home * W, title[2] + 84) : c.home * W);
  const cows = [.36, .585, .915].map((home, i) => ({ home, x: 0, y: 0, dir: i % 2 ? -1 : 1, state: 'graze', t: i * 2, a: 0, vy: 0, step: 0 }));
  const gun = { x: 0, y: 0, a: 0, to: 0, kick: 0, kv: 0, glow: 0, s: 1 }, soil = (x) => land - Math.sin(x / W * 5.1 + .9) * 11 * u - Math.sin(x / W * 11 + 2) * 4 * u;

  /* ---------------------------------------------------------------- small drawing tools */
  const fill = (c) => { g.fillStyle = c; g.fill(); }, line = (w, c = K) => { g.lineWidth = w; g.strokeStyle = c; g.stroke(); }, oval = (x, y, a, b = a, t0 = 0, t1 = TAU) => { g.beginPath(); g.ellipse(x, y, a, b, 0, t0, t1); };
  const star = (x, y, s, thin = .13, turn = 0) => { g.beginPath(); for (let i = 0; i < 4; i++) { const a = turn + i * TAU / 4, b = a + TAU / 8, c = a + TAU / 4; if (!i) g.moveTo(x + Math.sin(a) * s, y - Math.cos(a) * s); g.quadraticCurveTo(x + Math.sin(b) * s * thin, y - Math.cos(b) * s * thin, x + Math.sin(c) * s, y - Math.cos(c) * s); } g.closePath(); };
  const boomerang = (x, y, s, turn) => { g.save(); g.translate(x, y); g.rotate(turn); g.scale(s, s); g.beginPath(); g.moveTo(-1, .42); g.bezierCurveTo(-.72, -.36, -.28, -.62, 0, -.62); g.bezierCurveTo(.28, -.62, .72, -.36, 1, .42); g.bezierCurveTo(1.06, .62, .84, .66, .72, .5); g.bezierCurveTo(.46, .08, .22, -.08, 0, -.08); g.bezierCurveTo(-.22, -.08, -.46, .08, -.72, .5); g.bezierCurveTo(-.84, .66, -1.06, .62, -1, .42); g.closePath(); g.restore(); };
  const paths = {}, words = new Map(), set = (s) => { if (!words.has(s)) { if (words.size > 300) words.clear(); words.set(s, layout(s)); } return words.get(s); };
  /* our block letters: y is their middle; x is the middle, or the left (align 0) or right (1) end */
  const word = (s, x, y, size, c, { align = .5, edge = 0, ink = K, turn = 0, drop = 0, dropInk = R } = {}) => { const L = set(s), k = size / 100; for (let layer = drop ? 0 : 1; layer < 2; layer++) { g.save(); g.translate(x + (layer ? 0 : drop), y + (layer ? 0 : drop)); g.rotate(turn); g.scale(k, k); g.translate(-L.width * align, -50); for (const q of L.items) { if (!q.d) continue; const p = (paths[q.ch] ??= new Path2D(GLYPHS[q.ch].d)); g.save(); g.translate(q.x, 0); if (edge && layer) { g.lineJoin = 'round'; g.lineWidth = edge * 2 / k; g.strokeStyle = ink; g.stroke(p); } g.fillStyle = layer ? c : dropInk; g.fill(p); g.restore(); } g.restore(); } };

  /* ---------------------------------------------------------------- the farm, drawn once */
  const scenery = () => {
    const was = g; g = back.getContext('2d', { alpha: false }); g.setTransform(px, 0, 0, px, 0, 0); const q = rng(4), base = land; g.fillStyle = NONE; g.fillRect(0, 0, W, H); g.lineJoin = g.lineCap = 'round';
    /* the air thickens towards the ground */
    const air = g.createLinearGradient(0, base - H * .42, 0, base); air.addColorStop(0, C(0, 0, 0)); air.addColorStop(1, C(.34, 0, 0)); g.fillStyle = air; g.fillRect(0, base - H * .42, W, H * .44);
    /* a planet with a ring */
    const X = small ? W * .16 : W * .175, Y = small ? H * .27 : H * .34, Z = small ? 58 : 118 * u, ring = (a, b) => { g.save(); g.translate(X, Y); g.rotate(-.32); oval(0, 0, Z * 1.62, Z * .36, a, b); line(7 * u); oval(0, 0, Z * 1.62, Z * .36, a, b); line(2.4 * u, NONE); g.restore(); }; ring(0, TAU); g.save(); oval(X, Y, Z); fill(M); g.clip(); g.beginPath(); g.rect(0, 0, W, H); g.ellipse(X - Z * .28, Y - Z * .24, Z * 1.06, Z * 1.06, 0, 0, TAU); g.fillStyle = SHADE[M]; g.fill('evenodd'); g.beginPath(); for (const [a, b, c] of [[-.4, -.3, .16], [.15, -.52, .09], [-.12, .22, .11], [.42, .1, .07]]) { g.moveTo(X + (a + c) * Z, Y + b * Z); g.ellipse(X + a * Z, Y + b * Z, c * Z, c * Z * .8, 0, 0, TAU); } g.fillStyle = C(0, .3, 1); g.fill(); g.restore();
    g.lineCap = 'butt'; ring(-.05, Math.PI + .05); g.lineCap = 'round';
    /* boomerangs, atoms, stars */
    const bo = small ? [[.86, .235, 26, .5, C(.42, 0, 0)], [.62, .43, 20, 2.6, M]] : [[.90, .30, 62, .55, C(.42, 0, 0)], [.655, .16, 34, 2.7, M], [.375, .47, 38, -.5, C(0, .38, 0)], [.045, .62, flat ? 0 : 34, 3.4, C(.42, 0, 0)]]; for (const [x, y, s, a, c] of bo) { boomerang(x * W, y * H, s * (small ? 1 : u), a); fill(c); boomerang(x * W + 4 * u, y * H + 3 * u, s * (small ? 1 : u), a); line(1.7 * u); }
    const atom = (x, y, s) => { for (let i = 0; i < 3; i++) { g.save(); g.translate(x, y); g.rotate(i * Math.PI / 3 + .2); oval(0, 0, s, s * .34); line(1.7 * u); const a = 1 + i * 2.1; oval(Math.cos(a) * s, Math.sin(a) * s * .34, 5 * u); fill([R, M, T][i]); line(1.4 * u); g.restore(); } oval(x, y, 7 * u); fill(K); }; if (small) atom(W * .8, H * .36, 34); else atom(W * .775, H * .47, 58 * u);
    for (let i = 0, n = small ? 16 : 34; i < n; i++) { const x = q() * W, y = (small ? .16 : .06) * H + q() * (base - H * .2), s = (4 + q() ** 3 * 17) * u; if (Math.abs(x - mid) < 190 && y < 130) continue; star(x, y, s, .1); fill(q.pick([K, K, R, T, T])); }
    /* far hills in dots, near hills in solid teal */
    const hills = (y, a, f, o, c) => { g.beginPath(); g.moveTo(-10, H); for (let x = -10; x <= W + 10; x += 8) g.lineTo(x, y - (Math.sin(x / W * f + o) * .5 + .5) * a - Math.sin(x / W * f * 2.3 + o * 2) * a * .16); g.lineTo(W + 10, H); g.closePath(); fill(c); };
    hills(base - 14 * u, 92 * u, 7.4, 1.1, C(.52, 0, 0)); hills(base + 6 * u, 62 * u, 5.2, 3.9, T);
    const tree = (x, s, c, kind) => { const y = soil(x) + 6 * u; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - s * 1.5); line(4.4 * u); if (kind === 0) oval(x, y - s * 1.75, s * .62, s * .8); else { g.beginPath(); g.moveTo(x, y - s * 2.9); g.bezierCurveTo(x + s * .9, y - s * 1.5, x + s * .66, y - s * .8, x, y - s * .8); g.bezierCurveTo(x - s * .66, y - s * .8, x - s * .9, y - s * 1.5, x, y - s * 2.9); g.closePath(); } fill(c); g.save(); g.translate(3 * u, 2 * u); line(2.2 * u); g.restore(); g.beginPath(); g.moveTo(x, y - s * .9); g.lineTo(x, y - s * 2.1); for (let i = 0; i < 3; i++) { const v = y - s * (1.2 + i * .3); g.moveTo(x, v); g.lineTo(x + s * .26, v - s * .2); g.moveTo(x, v + s * .06); g.lineTo(x - s * .26, v - s * .14); } line(2 * u); };
    const barn = (x, s) => { const y = soil(x) + 8 * u; g.beginPath(); g.rect(x + s * .62, y - s * 1.42, s * .42, s * 1.42); fill(M); line(3 * u); oval(x + s * .83, y - s * 1.42, s * .21, s * .24, Math.PI, 0); fill(K); g.beginPath(); for (let i = 1; i < 6; i++) { g.moveTo(x + s * .62, y - s * .24 * i); g.lineTo(x + s * 1.04, y - s * .24 * i); } line(1.6 * u); g.beginPath(); g.moveTo(x - s * .6, y); g.lineTo(x - s * .6, y - s * .62); g.lineTo(x - s * .42, y - s * .98); g.lineTo(x, y - s * 1.2); g.lineTo(x + s * .42, y - s * .98); g.lineTo(x + s * .6, y - s * .62); g.lineTo(x + s * .6, y); g.closePath(); fill(R); line(3.4 * u); g.beginPath(); g.moveTo(x - s * .68, y - s * .56); g.lineTo(x - s * .47, y - s * 1.02); g.lineTo(x, y - s * 1.27); g.lineTo(x + s * .47, y - s * 1.02); g.lineTo(x + s * .68, y - s * .56); line(7 * u); g.beginPath(); g.rect(x - s * .25, y - s * .52, s * .5, s * .52); fill(NONE); line(3 * u); g.beginPath(); g.moveTo(x - s * .25, y - s * .52); g.lineTo(x + s * .25, y); g.moveTo(x + s * .25, y - s * .52); g.lineTo(x - s * .25, y); line(3 * u); oval(x, y - s * .82, s * .1); fill(NONE); line(2.6 * u); };
    if (small) { tree(W * .9, 26, T, 0); tree(W * .81, 19, R, 1); barn(W * .15, 38); tree(W * .035, 22, M, 1); } else { tree(W * .955, 52 * u, M, 1); tree(W * .905, 38 * u, R, 0); barn(W * .80, 88 * u); tree(W * .685, 40 * u, T, 1); if (!flat) { tree(W * .245, 44 * u, R, 1); tree(W * .205, 34 * u, M, 0); tree(W * .035, 50 * u, T, 0); } }
    /* the ground itself and some grass */
    g.beginPath(); g.moveTo(-10, H + 10); for (let x = -10; x <= W + 10; x += 8) g.lineTo(x, soil(x)); g.lineTo(W + 10, H + 10); g.closePath(); fill(M);
    g.beginPath(); g.moveTo(-10, soil(-10)); for (let x = 0; x <= W + 10; x += 8) g.lineTo(x, soil(x)); line(3.4 * u);
    g.beginPath(); for (let i = 0, n = small ? 10 : 30; i < n; i++) { const x = q() * W, y = lerp(soil(x) + 12 * u, small ? soil(x) + 40 : H - 30, q() ** 1.4), s = (5 + q() * 5) * u; if (!small && !clean && x < 500 && y > H - 250) continue; g.moveTo(x - s, y - s); g.lineTo(x, y); g.lineTo(x + s * .1, y - s * 1.5); g.moveTo(x, y); g.lineTo(x + s, y - s * .8); } line(1.8 * u);
    g = was;
  };
  stage.onResize((w, h, pr) => {
    W = w; H = h; px = pr; small = w < 700 && h > w * .8; flat = !small && h < 520 && !clean; u = clamp(Math.min(w, h * 1.2) / 1000, .56, 1.5); land = small ? (clean ? h * .80 : h - 306) : clean ? h * .80 : flat ? h - 110 : h - Math.max(264, h * .262); gun.x = w / 2; gun.y = small ? (clean ? h - 60 : h - 264) : flat ? h - 46 : h - (clean ? 30 : 44) - 46 * u; gun.s = small ? .56 : flat ? .44 : u * 1.02;
    ['.logo', '.tools'].forEach((q, i) => { const b = document.querySelector(q)?.getBoundingClientRect(); top.set(b?.width ? [b.left, b.top, b.right, b.bottom] : [-99, -99, -98, -98], i * 4); });
    const b = flat && document.querySelector('.label')?.getBoundingClientRect(); title.set(b?.width ? [b.left, b.top, b.right, b.bottom] : [-99, -99, -98, -98]); mid = flat && top[2] > 0 && top[4] > top[2] ? (top[2] + top[4]) / 2 : w / 2;
    for (const c of [art, back]) { c.width = cv.width; c.height = cv.height; } scenery(); if (plate) { gl.deleteTexture(plate.tex); rubbed?.free(); sheet?.free(); rubbed = sheet = null; } plate = texture(gl, art); for (const c of cows) if (c.state === 'graze') c.x = field(c);
  });

  /* ---------------------------------------------------------------- everything that moves */
  const foes = [], shots = [], bits = [], blots = [], pops = [], rings = [], jolt = [0, 0, 0, 0].map(() => ({ x: 0, y: 0, vx: 0, vy: 0 })); let mode = 'demo', left = GAME, score = 0, best = store.get('raygun.best', 0), hold = 0, spawnIn = 0, stop = 0, cool = 0, tally = null, card = 0, idle = 0, now = 0;
  const knock = (p) => { if (calm()) return; for (const j of jolt) { const a = r() * TAU; j.vx += Math.cos(a) * p * 60; j.vy += Math.sin(a) * p * 60; } };
  const pan = (x) => clamp(x / W * 2 - 1, -1, 1) * .7, sky = () => (small ? 182 : flat ? 66 : 96);
  const spawn = (kind, over = {}) => {
    const k = KIND[kind], side = r() < .5 ? -1 : 1, f = { kind, ink: k.ink, r: k.r * (small ? .60 : u), x: side < 0 ? -90 : W + 90, y: lerp(sky() + 30 * u, land - 250 * u, r()), vx: 0, vy: 0, tx: 0, ty: 0, t: 0, next: 0, stay: 9 + r() * 5, tilt: 0, squash: 0, block: 0, seed: r() * 9, phase: '', side, by: 0, fear: 0, beam: 0, hum: 0, aim: 0, gone: false, ...over };
    if (kind === 'gold') { f.y0 = f.y = lerp(sky() + 20, H * .42, r()); f.vx = -side * W / (small ? 3.4 : 3.1); sound.tone({ f: 1200, to: 1900, type: 'triangle', d: .5, g: .07, wet: .5, pan: pan(f.x) }); }
    if (kind === 'thief') { const free = cows.filter((c) => c.state === 'graze' && c.x > 40 && c.x < W - 40); if (!free.length) return null; f.cow = over.cow || r.pick(free); f.phase = 'come'; f.y = sky(); }
    foes.push(f); return f;
  };
  const roam = (f) => { f.tx = lerp(f.r * 1.2, W - f.r * 1.2, r()); f.ty = lerp(sky() + f.r * .5, land - (small ? 150 : 215 * u), r()); f.next = 1.3 + r() * 1.5; };

  /* ---- shooting */
  const pace = () => SPEED * (small ? .62 : Math.max(.8, u)), dir = (a) => [Math.sin(a), -Math.cos(a)], reach = () => 196 * gun.s, aimAt = () => clamp(Math.atan2(P.x - gun.x, gun.y - P.y), -1.42, 1.42);
  const fire = () => {
    if (cool > 0) return; cool = .15; const [dx, dy] = dir(gun.a), k = reach(); gun.kv += 9; gun.glow = 1; shots.push({ x: gun.x + dx * k, y: gun.y + dy * k, dx, dy, n: 0, hits: 0, met: new Set(), way: [[gun.x + dx * k, gun.y + dy * k]], ring: 0, on: true, t: 0, end: 0 });
    sound.tone({ f: 1700, to: 150, type: 'sawtooth', d: .24, g: .15, lp: 5200, pan: pan(gun.x + dx * 300) }); sound.tone({ f: 2600, to: 900, type: 'square', d: .05, g: .04 }); if (tally) tally.shots++;
  };
  /* how far along a line from (x, y) a saucer is met, or -1 */
  const meets = (x, y, dx, dy, f, far) => { const a = f.r * 1.02 + 9 * u, b = f.r * .55 + 9 * u, X = (x - f.x) / a, Y = (y - f.y + f.r * .12) / b, DX = dx / a, DY = dy / b, A = DX * DX + DY * DY, B = X * DX + Y * DY, Q = X * X + Y * Y - 1; if (Q < 0) return 0; const D = B * B - A * Q; if (D < 0 || B > 0) return -1; const t = (-B - Math.sqrt(D)) / A; return t >= 0 && t <= far ? t : -1; };
  const wall = (x, y, dx, dy) => { const a = dx > 0 ? (W - 3 - x) / dx : dx < 0 ? (3 - x) / dx : 1e9, b = dy < 0 ? (3 - y) / dy : 1e9; return a < b ? [a, 0] : [b, 1]; };
  const front = (f) => Math.atan2(gun.y - f.y, gun.x - f.x), shielded = (f, dx, dy) => { const d = Math.atan2(-dy, -dx) - front(f); return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) < 1.05; };
  const say = (text, x, y, size, ink) => pops.push({ text, x: clamp(x, 60, W - 60), y: Math.max(y, sky()), size, ink, t: 0 });
  const blot = (x, y, s, ink, dx, dy) => { const p = new Path2D(), n = 9 + r() * 5 | 0; p.arc(0, 0, s * .52, 0, TAU); for (let i = 0; i < n; i++) { const a = i / n * TAU + r() * .5, along = 1 + Math.max(0, Math.cos(a) * dx + Math.sin(a) * dy) * 1.1, d = s * (.55 + r() * .75) * along, q = s * (.07 + r() * .15), X = Math.cos(a) * d, Y = Math.sin(a) * d, nx = -Math.sin(a) * s * .15, ny = Math.cos(a) * s * .15; p.moveTo(-nx, -ny); p.lineTo(X - nx * .3, Y - ny * .3); p.lineTo(X + nx * .3, Y + ny * .3); p.lineTo(nx, ny); p.closePath(); p.moveTo(X + q, Y); p.arc(X, Y, q, 0, TAU); if (r() < .5) { const e = d * (1.25 + r() * .35); p.moveTo(Math.cos(a) * e + q * .5, Math.sin(a) * e); p.arc(Math.cos(a) * e, Math.sin(a) * e, q * .5, 0, TAU); } } blots.push({ x, y, p, ink, t: 0 }); if (blots.length > 14) blots.shift(); };
  const burst = (f, s) => { for (const [k, x, y] of [['hull', -.5, 0], ['hull', .5, 0], ['dome', 0, -.5], ['ball', -.5, .3], ['ball', 0, .35], ['ball', .5, .3], ['ball', .1, 0]]) bits.push({ k, side: Math.sign(x) || 1, x: f.x + x * f.r, y: f.y + y * f.r, vx: s.dx * 190 * u + x * 420 * u + (r() - .5) * 160 * u, vy: s.dy * 150 * u - 170 * u + (r() - .5) * 200 * u, a: 0, va: (r() - .5) * 13, r: f.r, ink: f.ink, t: 0 }); if (bits.length > 90) bits.splice(0, bits.length - 90); };
  const strike = (f, s) => {
    s.met.add(f); const k = KIND[f.kind], times = 1 + s.n + s.hits, pts = k.pts * times; s.hits++; score += pts; foes.splice(foes.indexOf(f), 1); stop = calm() ? 0 : .05; knock(.9 + times * .35);
    blot(f.x, f.y, f.r * (1.15 + times * .08), f.ink, s.dx, s.dy); burst(f, s); rings.push({ x: f.x, y: f.y, a: 0, s: f.r * .7, grow: f.r * 3.2, t: 0, d: .42, round: true }); say(String(pts), f.x, f.y - f.r * .2, (small ? 17 : 30 * u) * (1 + Math.min(times - 1, 4) * .14), f.ink); if (times > 1) say('X' + times, f.x + f.r * 1.05, f.y - f.r * .95, small ? 15 : 21 * u, R);
    if (tally) { tally.hits++; tally.top = Math.max(tally.top, times); }
    sound.noise({ type: 'lowpass', f: 1500, to: 90, d: .34, g: .42, pan: pan(f.x), wet: .3 }); sound.tone({ f: 330, to: 55, type: 'square', d: .26, g: .13, lp: 1800, pan: pan(f.x) }); for (let i = 0; i < Math.min(times + 1, 5); i++) stage.after(.05 + i * .055, () => sound.tone({ f: 392 * 2 ** ([0, 4, 7, 12, 16][i] / 12) * (f.kind === 'gold' ? 2 : 1), type: 'triangle', d: .18, g: .12, wet: .4, pan: pan(f.x) }));
    if (f.cow && f.cow.state === 'lift') { f.cow.state = 'fall'; f.cow.t = 0; f.cow.vy = 0; if (tally) tally.cows++; }
    if (f.kind === 'split') for (const q of [-1, 1]) { const b = spawn('small', { x: f.x + q * f.r * .5, y: f.y, vx: q * 420 * u, vy: -160 * u, stay: 7 }); roam(b); b.tx = clamp(f.x + q * 260 * u, 40, W - 40); s.met.add(b); }
    for (const o of foes) if (Math.hypot(o.x - f.x, o.y - f.y) < 260 * u) o.fear = .8;
  };
  const fly = (s, dt) => {
    let go = pace() * dt, guard = 0; s.t += dt;
    while (s.on && go > .01 && guard++ < 12) {
      const [w, side] = wall(s.x, s.y, s.dx, s.dy); let d = Math.min(go, w), hit = null; for (const f of foes) { if (s.met.has(f)) continue; const t = meets(s.x, s.y, s.dx, s.dy, f, d); if (t >= 0) { d = t; hit = f; } }
      s.x += s.dx * d; s.y += s.dy * d; go -= d; s.ring += d; while (s.ring > 40 * u) { s.ring -= 40 * u; rings.push({ x: s.x - s.dx * s.ring, y: s.y - s.dy * s.ring, a: Math.atan2(s.dy, s.dx), s: 5 * u, grow: 20 * u, t: 0, d: .36 }); }
      if (hit) {
        if (hit.kind === 'shield' && shielded(hit, s.dx, s.dy)) { const a = Math.atan2(s.y - hit.y, s.x - hit.x), nx = Math.cos(a), ny = Math.sin(a), k = 2 * (s.dx * nx + s.dy * ny); if (k < 0) { s.dx -= k * nx; s.dy -= k * ny; } s.met.clear(); s.met.add(hit); hit.block = 1; hit.vx -= nx * 170 * u; hit.vy -= ny * 170 * u; s.n++; s.way.push([s.x, s.y]); knock(.35); sound.tone({ f: 1960, type: 'square', d: .1, g: .05, pan: pan(s.x) }); sound.tone({ f: 2930, type: 'triangle', d: .3, g: .1, wet: .5, pan: pan(s.x) }); if (s.n > 3) s.on = false; } else strike(hit, s);
        continue;
      }
      if (go > .01) { if (s.n >= 3) { s.on = false; break; } if (side) s.dy = -s.dy; else s.dx = -s.dx; s.n++; s.way.push([s.x, s.y]); s.met.clear(); rings.push({ x: s.x, y: s.y, a: 0, s: 6 * u, grow: 46 * u, t: 0, d: .3, round: true }); sound.tone({ f: 440 * 1.335 ** s.n, to: 470 * 1.335 ** s.n, type: 'triangle', d: .16, g: .17, wet: .3, pan: pan(s.x) }); }
    }
    if (s.on && s.y > soil(s.x)) { s.on = false; for (let i = 0; i < 6; i++) bits.push({ k: 'ball', side: 1, x: s.x, y: s.y - 2, vx: (r() - .5) * 300 * u, vy: -(.3 + r() * .7) * 330 * u, a: 0, va: 0, r: 26 * u, ink: M, t: 0 }); }
    if (!s.on) s.way.push([s.x, s.y]);
  };

  /* ---- saucers and cows */
  const steer = (f, dt, k, c) => { f.vx += ((f.tx - f.x) * k - f.vx * c) * dt; f.vy += ((f.ty - f.y) * k - f.vy * c) * dt; f.x += f.vx * dt; f.y += f.vy * dt; };
  const move = (f, dt, rush) => {
    f.t += dt; f.squash = damp(f.squash, 0, 9, dt); f.block = damp(f.block, 0, 6, dt); f.fear = Math.max(0, f.fear - dt); const bob = Math.sin(f.t * 3.1 + f.seed) * 16 * u;
    if (f.kind === 'gold') { f.x += f.vx * dt; f.y = f.y0 + Math.sin(f.t * 5) * 34 * u; if (Math.abs(f.x - W / 2) > W / 2 + 130) f.gone = true; }
    else if (f.kind === 'thief') {
      const c = f.cow, over = soil(c.x) - (small ? 170 : 225 * u);
      if (f.phase === 'come') { f.tx = c.x; f.ty = over; steer(f, dt, 5.5 * rush, 3.4); if (c.state !== 'graze') f.phase = 'leave'; else if (Math.hypot(f.x - c.x, f.y - over) < 16 * u + 6) f.phase = 'pull'; }
      else if (f.phase === 'pull') {
        f.tx = c.x; f.ty = over; steer(f, dt, 7, 4); f.beam = Math.min(1, f.beam + dt * 2.6);
        if (f.beam === 1 && c.state === 'graze') { c.state = 'lift'; c.t = 0; sound.tone({ f: 190, to: 125, type: 'sawtooth', a: .07, d: .55, g: .15, lp: 1100, pan: pan(c.x) }); }
        if (c.state === 'lift') { c.y -= (small ? 48 : 62 * u) * rush * dt; c.x += (f.x - c.x) * 4 * dt; c.a = Math.sin(c.t * 2.3) * .5; f.hum -= dt; if (f.hum < 0) { f.hum = .13; sound.tone({ f: 300 + (soil(c.x) - c.y) * 1.6 + Math.sin(f.t * 20) * 30, type: 'sine', a: .03, d: .14, g: .035, pan: pan(f.x) }); } if (c.y < f.y + f.r * .75) { c.state = 'gone'; c.t = 0; f.phase = 'leave'; } }
      } else { f.beam = Math.max(0, f.beam - dt * 4); f.tx = f.x + f.side * 60; f.ty = -200; steer(f, dt, 2.6, 1.6); if (f.y < -90) f.gone = true; }
    } else { f.next -= dt * rush; if (f.t > f.stay) { f.tx = f.x < W / 2 ? -260 : W + 260; f.ty = f.y - 40; if (f.x < -100 || f.x > W + 100) f.gone = true; } else if (f.next <= 0) roam(f); steer(f, dt, 2.5 * rush * (f.kind === 'small' ? 1.7 : 1), 2.1); }
    f.by = bob * (f.phase === 'pull' ? .3 : 1); f.tilt = damp(f.tilt, clamp(f.vx * .0011 / u, -.4, .4) + Math.sin(f.t * 2.3 + f.seed) * .05, 7, dt);
  };
  const herd = (c, i, dt) => {
    c.t += dt; if (c.state === 'graze') { c.y = soil(c.x); c.a = 0; const home = field(c); if (Math.abs(c.x - home) > 46 * u) c.dir = Math.sign(home - c.x); else if (c.t > 4 + i) { c.t = 0; c.dir = -c.dir; } const go = Math.abs(c.x - home) > 60 * u ? 70 : Math.max(0, Math.sin(c.t * 1.4 + i * 2)) * 12; c.step += go * dt * .11; c.x += c.dir * go * u * dt; }
    if (c.state === 'fall') { c.vy = damp(c.vy, (c.t < .35 ? 130 : 88) * u, 5, dt); c.y += c.vy * dt; c.a = Math.sin(c.t * 2.6) * .16; c.x += Math.cos(c.t * 1.3) * 12 * u * dt; if (c.y >= soil(c.x)) { c.state = 'graze'; c.t = 0; c.y = soil(c.x); score += 250; say('250', c.x, c.y - 70 * u, small ? 18 : 24 * u, T); sound.tone({ f: 523, d: .12, type: 'triangle', g: .14 }); stage.after(.1, () => sound.tone({ f: 784, d: .3, type: 'triangle', g: .14, wet: .4 })); } }
    if (c.state === 'gone' && c.t > 7) { c.state = 'graze'; c.t = 0; c.x = c.home < .5 ? -50 : W + 50; }
  };

  /* ---------------------------------------------------------------- the parts of the picture */
  const eye = (x, y, s, f) => { const a = f.fear > 0 ? -1.4 : front(f) - f.tilt; oval(x, y, s, s * (f.fear > 0 ? 1.25 : 1)); fill(NONE); line(2.6); oval(x + Math.cos(a) * s * .4, y + Math.sin(a) * s * .4, s * (f.fear > 0 ? .26 : .46)); fill(K); };
  const pilot = (f) => {
    const kind = KIND[f.kind].pilot;
    if (kind === 'one') { g.beginPath(); g.moveTo(-9, -44); g.quadraticCurveTo(-20, -58, -14, -62); g.moveTo(9, -44); g.quadraticCurveTo(20, -58, 14, -62); line(3); oval(0, -30, 24, 22); fill(T); line(3.4); eye(0, -32, 11, f); g.beginPath(); g.arc(0, -19, 6, .2, Math.PI - .2); line(2.6); }
    if (kind === 'three') { oval(0, -28, 29, 24); fill(M); line(3.4); for (const x of [-15, 0, 15]) eye(x, -34, 7.5, f); g.beginPath(); g.moveTo(-12, -18); g.quadraticCurveTo(0, -10, 12, -18); g.closePath(); fill(K); }
    if (kind === 'pair') for (const q of [-1, 1]) { oval(q * 17, -26, 15, 17); fill(q < 0 ? T : R); line(3.2); eye(q * 17, -30, 7.5, f); }
    if (kind === 'cross') { oval(0, -28, 26, 21); fill(R); line(3.4); eye(-10, -28, 8, f); eye(10, -28, 8, f); g.beginPath(); g.moveTo(-20, -42); g.lineTo(-3, -34); g.moveTo(20, -42); g.lineTo(3, -34); line(5); }
    if (kind === 'star') { oval(0, -30, 25, 22); fill(R); line(3.6); star(-10, -32, 11, .3); fill(NONE); star(11, -32, 11, .3); fill(NONE); }
  };
  const saucer = (f) => {
    g.save(); g.translate(f.x, f.y + f.by); g.rotate(f.tilt); const k = f.r / 100, dark = f.ink === K, D = f.kind === 'split' ? 58 : 47; g.scale(k * (1 + f.squash * .3), k * (1 - f.squash * .4)); g.lineJoin = g.lineCap = 'round';
    /* feet, glass, pilot */
    g.beginPath(); for (const x of [-50, 50]) { g.moveTo(x * .8, 20); g.lineTo(x, 42); } line(5); for (const x of [-50, 50]) { oval(x, 45, 7.5); fill(dark ? R : K); if (dark) line(3); }
    oval(0, -12, D, 58, Math.PI, 0); g.closePath(); fill(C(.24, 0, 0)); pilot(f); oval(0, -12, D, 58, Math.PI, 0); g.closePath(); line(6); g.beginPath(); g.ellipse(0, -12, D * .74, 45, 0, Math.PI * 1.12, Math.PI * 1.38); line(5, NONE); g.beginPath(); g.moveTo(0, -70); g.lineTo(0, -84); line(4.5); oval(0, -89, 7); fill(Math.sin(f.t * 9) > 0 ? R : NONE); line(3.6);
    /* hull */
    oval(0, 0, 100, 30); fill(f.ink); g.save(); g.clip(); g.beginPath(); g.rect(-110, -40, 220, 80); g.ellipse(-8, -15, 118, 32, 0, 0, TAU, true); g.fillStyle = dark ? R : SHADE[f.ink]; g.fill('evenodd'); g.restore(); oval(0, 0, 100, 30); line(6); if (dark) { oval(0, -3, 88, 20, Math.PI * 1.05, Math.PI * 1.95); line(3, NONE); }
    for (let i = 0; i < 7; i++) { const x = -75 + i * 25, on = (i + Math.floor(f.t * 7)) % 3 === 0; oval(x, 1 + 11 * Math.sqrt(1 - (x / 96) ** 2), 6.6, 6); fill(on ? NONE : dark ? M : K); }
    oval(0, 27, 34, 13, 0, Math.PI); g.closePath(); fill(K); if (f.kind === 'gold') { star(0, 0, 25, .24, f.t * 2); fill(NONE); }
    g.restore();
    if (f.kind === 'shield') { const q = f.r * 1.34; g.save(); g.translate(f.x, f.y + f.by); g.rotate(front(f)); oval(0, 0, q, q, -.96, .96); line((9 + f.block * 5) * u); oval(0, 0, q, q, -.96, .96); line((4.6 + f.block * 5) * u, f.block > .1 ? NONE : R); oval(0, 0, q + 11 * u, q + 11 * u, -.55, .55); line(2.4 * u); g.restore(); }
  };
  const cone = (f) => { if (!(f.beam > 0)) return; const top = f.y + f.r * .3 + f.by, end = soil(f.x) + 4 * u, y = lerp(top, end, f.beam), a = f.r * .3, b = lerp(a, f.r * 1.05, f.beam); g.save(); g.globalCompositeOperation = 'lighter'; g.beginPath(); g.moveTo(f.x - a, top); g.lineTo(f.x + a, top); g.lineTo(f.x + b, y); g.lineTo(f.x - b, y); g.closePath(); fill(C(0, 0, .5)); g.clip(); for (let i = 0; i < 6; i++) { const q = 1 - ((f.t * .9 + i / 6) % 1); oval(f.x, lerp(top, y, q), lerp(a, b, q) * 1.02, lerp(a, b, q) * .2); line(6 * u, C(0, 0, .5)); } g.restore(); g.beginPath(); g.moveTo(f.x - a, top); g.lineTo(f.x - b, y); g.moveTo(f.x + a, top); g.lineTo(f.x + b, y); g.setLineDash([9 * u, 7 * u]); g.lineDashOffset = f.t * 60 * u; line(2.2 * u); g.setLineDash([]); };
  const cow = (c) => {
    if (c.state === 'gone') return; const s = small ? .66 : u * 1.02, up = c.state !== 'graze', w = up ? 1 : 0, nod = up ? 0 : Math.max(0, Math.sin(c.t * 1.1)); g.save(); g.translate(c.x, c.y);
    if (c.state === 'fall' && c.t > .12) { const o = ease.outBack(clamp((c.t - .12) / .4)); g.save(); g.rotate(c.a * .5); g.scale(s * o, s * o); g.beginPath(); for (const x of [-40, -14, 14, 40]) { g.moveTo(x, -104); g.lineTo(0, -34); } line(2); for (let i = 0; i < 4; i++) { const x0 = -46 + i * 23; g.beginPath(); g.moveTo(x0, -104); g.quadraticCurveTo(x0 * .8, -146, 0, -152); g.quadraticCurveTo((x0 + 23) * .8, -146, x0 + 23, -104); g.quadraticCurveTo(x0 + 11.5, -112, x0, -104); fill(i % 2 ? NONE : R); line(2.8); } g.restore(); }
    g.scale(s * c.dir, s); if (up) { g.translate(0, -24); g.rotate(c.a * c.dir); g.translate(0, 24); } g.lineJoin = g.lineCap = 'round';
    g.beginPath(); for (let i = 0; i < 4; i++) { const x = [-27, -17, 15, 25][i], q = up ? [-7, -3, 4, 8][i] : Math.sin(c.step * 6 + i * 2.2) * 2.6; g.moveTo(x, -14); g.lineTo(x + q, w ? -1 : 0); } line(6.4); g.beginPath(); g.moveTo(-37, -34); g.quadraticCurveTo(-50, -30, -46 - w * 4, -14 - w * 18); line(3); oval(-46 - w * 4, -13 - w * 18, 3.6); fill(K);
    const body = () => { g.beginPath(); g.moveTo(-36, -38); g.quadraticCurveTo(-8, -45, 24, -40); g.quadraticCurveTo(36, -36, 32, -20); g.quadraticCurveTo(30, -10, 18, -11); g.lineTo(-26, -10); g.quadraticCurveTo(-42, -14, -36, -38); g.closePath(); }; body(); fill(NONE); g.save(); g.clip(); g.beginPath(); g.ellipse(-18, -34, 13, 9, .3, 0, TAU); g.moveTo(24, -20); g.ellipse(12, -19, 12, 8, -.4, 0, TAU); g.moveTo(-26, -14); g.ellipse(-33, -14, 9, 7, 0, 0, TAU); fill(K); g.restore(); body(); line(3.4); oval(-14, -9, 7, 5, 0, Math.PI); fill(C(0, .42, 0)); line(2.4);
    g.save(); g.translate(34, -36 - (up ? 4 : nod * -6)); g.rotate(nod * .35); g.beginPath(); g.moveTo(-6, -11); g.quadraticCurveTo(-12, -19, -4, -21); g.moveTo(8, -11); g.quadraticCurveTo(15, -18, 9, -21); line(3); g.beginPath(); g.ellipse(-12, -6, 7, 3.6, -.4, 0, TAU); fill(K); g.beginPath(); g.moveTo(-9, -11); g.lineTo(10, -11); g.quadraticCurveTo(17, 0, 18, 8); g.quadraticCurveTo(12, 16, 2, 12); g.quadraticCurveTo(-9, 4, -9, -11); g.closePath(); fill(NONE); line(3.2); g.beginPath(); g.ellipse(12, 8, 8.5, 6, .3, 0, TAU); fill(C(0, .42, 0)); line(2.4); oval(2, -3, up ? 4.4 : 2.6); fill(up ? NONE : K); if (up) { line(2); oval(2.6, -3, 1.6); fill(K); } g.restore(); oval(25, -20, 4.6, 5.2); fill(M); line(2.4); g.restore();
  };
  const theGun = () => {
    const back2 = gun.kick; g.save(); g.translate(gun.x, gun.y); g.scale(gun.s, gun.s); g.lineJoin = g.lineCap = 'round';
    /* the foot it turns on */
    g.beginPath(); g.moveTo(-112, 62); g.bezierCurveTo(-104, 6, -58, -20, 0, -20); g.bezierCurveTo(58, -20, 104, 6, 112, 62); g.closePath(); fill(K); g.lineCap = 'butt'; g.beginPath(); g.moveTo(-96, 44); g.lineTo(96, 44); line(10, M); g.setLineDash([11, 13]); g.beginPath(); g.moveTo(-90, 44); g.lineTo(94, 44); line(10); g.setLineDash([]); g.lineCap = 'round'; for (const x of [-64, 64]) { oval(x, 20, 7); fill(NONE); }
    g.rotate(gun.a); g.translate(0, back2 * 30);
    /* swept fins */
    for (const q of [-1, 1]) { const fin = () => { g.beginPath(); g.moveTo(q * 34, -58); g.bezierCurveTo(q * 74, -44, q * 104, 0, q * 116, 62); g.bezierCurveTo(q * 104, 58, q * 92, 48, q * 80, 34); g.bezierCurveTo(q * 66, 38, q * 48, 40, q * 26, 42); g.closePath(); }; fin(); fill(T); g.save(); g.clip(); g.beginPath(); g.moveTo(q * 34, -30); g.bezierCurveTo(q * 66, -16, q * 92, 24, q * 112, 70); g.lineTo(q * 20, 70); g.closePath(); fill(SHADE[T]); g.restore(); fin(); line(5); oval(q * 116, 63, 7); fill(R); line(4); }
    /* cooling rings and the barrel */
    g.beginPath(); g.moveTo(-15, -96); g.lineTo(-7, -186); g.lineTo(7, -186); g.lineTo(15, -96); g.closePath(); fill(K); const pack = 1 - clamp(back2, 0, 1) * .45; [[44, M], [36, R], [28, M], [20, R]].forEach(([w, c], i) => { const y = -106 - i * 20 * pack; oval(0, y, w, 8.5); fill(c); g.save(); g.clip(); g.beginPath(); g.rect(w * .15, y - 10, w, 20); fill(SHADE[c]); g.restore(); oval(0, y, w, 8.5); line(4.6); });
    /* the body */
    const body = () => { g.beginPath(); g.moveTo(0, 60); g.bezierCurveTo(50, 60, 64, 10, 56, -34); g.bezierCurveTo(50, -76, 30, -98, 17, -104); g.lineTo(-17, -104); g.bezierCurveTo(-30, -98, -50, -76, -56, -34); g.bezierCurveTo(-64, 10, -50, 60, 0, 60); g.closePath(); };
    body(); fill(R); g.save(); g.clip(); g.beginPath(); g.moveTo(70, -110); g.lineTo(24, -110); g.bezierCurveTo(46, -60, 44, 20, 0, 64); g.lineTo(70, 64); g.closePath(); fill(SHADE[R]); g.beginPath(); g.moveTo(-60, -50); g.quadraticCurveTo(0, -34, 60, -50); g.lineTo(60, -68); g.quadraticCurveTo(0, -52, -60, -68); g.closePath(); fill(M); line(4.4); g.beginPath(); g.moveTo(-40, -28); g.quadraticCurveTo(-48, 8, -28, 38); line(7, NONE); g.restore(); body(); line(5.6);
    /* the window with the charge in it */
    const hot = gun.glow > .05; oval(0, 4, 27); fill(K); oval(0, 4, 20); fill(hot ? NONE : M); g.save(); oval(0, 4, 20); g.clip(); for (let i = 0; i < 3; i++) { const q = (now * 1.5 + i / 3) % 1; oval(0, 4, 21 * q); line(3.4, hot ? R : K); } g.restore(); g.beginPath(); g.arc(0, 4, 23.5, 3.5, 4.4); line(3, NONE);
    /* the muzzle */
    oval(0, -190, 12.5); fill(gun.glow > .3 ? NONE : R); line(5); oval(-4, -194, 3); fill(NONE); if (gun.glow > .25) { star(0, -196, 64 * gun.glow, .16, gun.kick); fill(NONE); line(3.4); star(0, -196, 38 * gun.glow, .2, .78); fill(M); }
    g.restore();
  };
  const guide = () => { let x = gun.x, y = gun.y, [dx, dy] = dir(gun.a), n = 0, d = 0; const k = reach() + 18 * u, gap = 21 * u, far = small ? 620 : 1250 * u; x += dx * k; y += dy * k; let at = gap - (now * 46 * u) % gap; g.beginPath(); while (d < far && n < 3) { const [w, side] = wall(x, y, dx, dy); while (at < w && d + at < far) { const X = x + dx * at, Y = y + dy * at, s = 2.7 * u * (1 - (d + at) / far * .6); if (Y > soil(X)) return fill(K); g.moveTo(X + s, Y); g.arc(X, Y, s, 0, TAU); at += gap; } d += w; at -= w; x += dx * w; y += dy * w; if (side) dy = -dy; else dx = -dx; n++; } fill(K); };
  /* black words with a rim of bare paper, all rims first, so that no letter cuts into the next */
  const clear = (s, x, y, size, o) => { word(s, x, y, size, NONE, { ...o, edge: 5, ink: NONE }); word(s, x, y, size, K, o); };
  const touch = matchMedia('(hover: none)').matches;
  const clock = () => {
    const y = small ? 106 : clean ? 40 : flat ? 34 : 50, s = small ? .74 : flat ? .62 : clamp(u, .74, 1.1), c = mid || W / 2, hurry = mode === 'play' && left < 10 && left > 0, beat = hurry ? 1 + .16 * Math.max(0, 1 - (1 - left % 1) * 4) : 1;
    g.save(); g.translate(c, y); g.scale(s * beat, s * beat); for (const [o, c] of [[5, hurry ? K : R], [0, hurry ? R : K]]) { g.beginPath(); g.moveTo(-56 + o, -27 + o); g.quadraticCurveTo(o, -37 + o, 58 + o, -29 + o); g.quadraticCurveTo(66 + o, o, 55 + o, 28 + o); g.quadraticCurveTo(o, 36 + o, -59 + o, 27 + o); g.quadraticCurveTo(-66 + o, o, -56 + o, -27 + o); g.closePath(); fill(c); } g.restore(); word(String(Math.max(0, Math.ceil(left))), c, y, 36 * s * beat, NONE);
    clear(String(score), c - 80 * s, y, 32 * s, { align: 1 });
    cows.forEach((cow, i) => { g.save(); g.translate(c + (98 + i * 40) * s, y); g.scale(1.25 * s, 1.25 * s); if (cow.state === 'gone') { g.beginPath(); g.moveTo(-8, -8); g.lineTo(8, 8); g.moveTo(8, -8); g.lineTo(-8, 8); line(4); } else { g.beginPath(); g.ellipse(-11, -5, 6, 3, .4, 0, TAU); g.moveTo(17, -5); g.ellipse(11, -5, 6, 3, -.4, 0, TAU); fill(K); g.beginPath(); g.moveTo(-9, -10); g.lineTo(9, -10); g.quadraticCurveTo(9, 4, 6, 9); g.lineTo(-6, 9); g.quadraticCurveTo(-9, 4, -9, -10); g.closePath(); fill(NONE); line(2.6); oval(0, 7, 7.5, 5); fill(C(0, .42, 0)); line(2.2); oval(-4, -2, 1.7); fill(K); oval(4, -2, 1.7); fill(K); } g.restore(); });
    if (mode === 'demo' && !clean && now % 1.5 < 1.05) clear(P.type === 'touch' || small || touch ? 'TAP TO PLAY' : 'CLICK TO PLAY', c, y + 62 * s, 17 * Math.max(s, .72));
  };
  const poster = () => { const k = ease.outBack(clamp(card / .5)); if (card <= 0) return; const s = small ? Math.min(.56, W / 690) : flat ? .5 : clamp(u, .7, 1.2); g.save(); g.translate(W / 2, H * .36); g.rotate(-.035 * k); g.scale(s * k, s * k); for (const [o, c] of [[14, R], [0, K]]) { g.beginPath(); g.moveTo(-300 + o, -118 + o); g.quadraticCurveTo(o, -156 + o, 306 + o, -124 + o); g.quadraticCurveTo(334 + o, o, 300 + o, 122 + o); g.quadraticCurveTo(o, 156 + o, -310 + o, 116 + o); g.quadraticCurveTo(-332 + o, o, -300 + o, -118 + o); g.closePath(); fill(c); } for (const [x, q, z, c] of [[-262, -84, 26, M], [270, 82, 22, R], [252, -92, 14, NONE], [-254, 88, 13, T]]) { star(x, q, z, .13, card * .4); fill(c); } const v = String(Math.round(score * ease.out(clamp((card - .25) / .7)))); word(v, 0, -18, Math.min(118, 520 / (set(String(score)).width / 100)), NONE, { drop: 7 }); word(tally.record ? 'NEW BEST' : 'BEST ' + best, 0, 84, 30, tally.record ? M : NONE); g.restore(); };

  /* ---------------------------------------------------------------- the player who is not there: finds a line to a saucer, straight or off a wall */
  const bot = { f: null, way: [0, 0], wait: .5, tired: 0 }, routes = [[0, 0], [-1, 0], [1, 0], [0, 1], [2, 0], [-2, 0]];
  const angleTo = (f, way) => { let tx = f.x, ty = f.y, time = 0; for (let i = 0; i < 3; i++) { tx = f.x + f.vx * time * .8; ty = f.y + (f.kind === 'gold' ? 0 : f.vy * time * .8); const X = way[0] === 0 ? tx : way[0] === -1 ? -tx : way[0] === 1 ? 2 * W - tx : way[0] === 2 ? 2 * W + tx : tx - 2 * W, dx = X - gun.x, dy = (way[1] ? -ty : ty) - gun.y; time = Math.max(0, Math.hypot(dx, dy) - reach()) / pace(); f.aim = Math.atan2(dx, -dy); } return f.aim; };
  const think = (dt) => {
    bot.wait -= dt; if (!bot.f || !foes.includes(bot.f) || bot.tired <= 0) { let top = 0; bot.f = null; bot.tired = 1.1; for (const f of foes) { if (f.x < 30 || f.x > W - 30 || f.t < .5 || f.phase === 'come') continue; for (const way of routes) { const n = Math.abs(way[0]) + way[1], a = angleTo(f, way); if (Math.abs(a) > 1.3) continue; const dx = Math.sin(a) * (Math.abs(way[0]) === 1 ? -1 : 1), dy = -Math.cos(a) * (way[1] ? -1 : 1); if (f.kind === 'shield' && shielded(f, dx, dy)) continue; const v = KIND[f.kind].pts * (1 + n * .75) * (f.phase === 'pull' && f.cow.state === 'lift' ? 4 : 1) * (.55 + r() * .9) / (1 + Math.abs(a - gun.a) * .8); if (v > top) { top = v; bot.f = f; bot.way = way; } } } }
    if (!bot.f) { gun.to = Math.sin(now * .9) * .5; return; } bot.tired -= dt; gun.to = clamp(angleTo(bot.f, bot.way), -1.42, 1.42); if (bot.wait < 0 && Math.abs(gun.a - gun.to) < .022 && !(bot.f.phase === 'pull' && (bot.f.cow.state === 'graze' || bot.f.cow.t < .9))) { fire(); bot.wait = .34 + r() * .3; bot.tired = 0; }
  };

  /* ---------------------------------------------------------------- games */
  const again = el('button', { type: 'button', className: 'chip gun-again', hidden: true, onclick: () => { begin(); cv.focus(); } }, 'Play again'), news = el('p', { className: 'sr', 'aria-live': 'polite' }); ui.className = 'gun'; ui.append(again, news);
  const reset = () => { for (const l of [foes, shots, bits, pops, rings, blots]) l.length = 0; for (const c of cows) if (c.state !== 'graze') { c.state = 'graze'; c.x = field(c); } score = 0; stop = 0; card = 0; again.hidden = true; bot.f = null; };
  const demo = () => { reset(); mode = 'demo'; tally = null; left = 44; spawnIn = 1.1; r = rng(23); for (const [k, x, y] of [['plain', .24, .30], ['split', .70, .26], ['plain', .47, .40]]) roam(spawn(k, { x: x * W, y: y * H, t: .6 })); spawn('thief', { cow: cows[1], x: W * .92, t: .6 }); };
  const begin = () => { reset(); mode = 'play'; left = GAME; spawnIn = .1; tally = { shots: 0, hits: 0, cows: 0, top: 1, record: false }; r = rng((Math.random() * 1e9) | 0); for (const x of [.3, .68]) roam(spawn('plain', { x: x * W, y: H * .3, t: .5 })); hint('Shots off a wall count double.'); news.textContent = 'Go'; };
  const finish = () => { mode = 'over'; idle = 0; card = -.7; tally.record = score > best; if (tally.record) { best = score; store.set('raygun.best', best); } for (const f of foes) { f.stay = 0; if (f.phase) f.phase = 'leave'; } news.textContent = `Time is up. ${score} points. Your best is ${best}.`; hint(`${tally.hits} hit with ${tally.shots} shots${tally.cows ? `, ${tally.cows} ${tally.cows > 1 ? 'cows' : 'cow'} saved` : ''}.`); [523, 392, 440, 659].forEach((f, i) => stage.after(i * .14, () => sound.tone({ f, type: 'square', d: .22, g: .08, lp: 3000, wet: .4 }))); };
  const wave = (dt) => {
    if (mode === 'play' && !tally.told && foes.some((f) => f.kind === 'shield')) { tally.told = true; hint('A shield is open at the back.'); } const p = clamp(1 - left / GAME), most = lerp(4, small ? 7 : 10, p); spawnIn -= dt; if (spawnIn > 0 || foes.length >= most) return; spawnIn = lerp(1.35, .5, p) * (.7 + r() * .6); const has = (k) => foes.some((f) => f.kind === k), w = [['plain', 5], ['thief', has('thief') ? 0 : 3], ['split', p > .08 ? 2 : 0], ['shield', p > .2 ? 1.8 : 0], ['gold', p > .12 && !has('gold') ? .8 + p : 0]]; let sum = 0; for (const q of w) sum += q[1]; let v = r() * sum; for (const q of w) if ((v -= q[1]) < 0) { if (!spawn(q[0])) spawn('plain'); break; }
  };
  const held = new Set(); addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('#how:popover-open')) return; const onButton = /^(BUTTON|A|INPUT)$/.test(document.activeElement?.tagName);
    if (/^Arrow(Left|Right)$/.test(e.key)) { held.add(e.key); idle = 0; e.preventDefault(); }
    if ((e.key === ' ' && !onButton) || e.key === 'ArrowUp') { e.preventDefault(); if (e.repeat) return; if (mode === 'demo' || (mode === 'over' && card > .6)) begin(); hold = 0; held.add('fire'); }
  }); addEventListener('keyup', (e) => { held.delete(e.key); if (e.key === ' ' || e.key === 'ArrowUp') held.delete('fire'); }); addEventListener('blur', () => held.clear());
  demo(); if (touch) hint('Tap where you want to shoot.'); window.__room = { gun, foes, cows, shots, begin, get mode() { return mode; }, get score() { return score; }, get left() { return left; }, set left(v) { left = v; } };

  /* ---------------------------------------------------------------- every frame */
  stage.run((dt, t) => {
    now = t; cool -= dt; idle += dt; if (P.dx || P.dy || P.down || held.size) idle = 0; const mine = mode === 'play' || (P.user && idle < 2.5), pointed = P.user && (P.type === 'mouse' || P.down);
    if (P.pressed && P.user) { if (mode === 'demo' || (mode === 'over' && card > .9)) begin(); if (mode === 'play') { gun.a = gun.to = aimAt(); cool = 0; fire(); hold = .3; } }
    else if ((P.down && P.user) || held.has('fire')) { hold -= dt; if (hold < 0 && mode === 'play') { fire(); hold = .24; } } else hold = 0;
    if (held.has('ArrowLeft') || held.has('ArrowRight')) gun.to = clamp(gun.to + (held.has('ArrowRight') ? 1 : -1) * 1.9 * dt, -1.42, 1.42); else if (mine && pointed && (P.dx || P.dy || P.down)) gun.to = aimAt(); else if (mode === 'demo' && !mine) think(dt);
    gun.a = damp(gun.a, gun.to, mine ? 30 : 9, dt); gun.kv += (-gun.kick * 420 - gun.kv * 26) * dt; gun.kick += gun.kv * dt; gun.glow = Math.max(0, gun.glow - dt * 7);
    const real = dt; if (stop > 0) { stop -= dt; dt *= .06; }
    const rush = 1 + clamp(1 - left / GAME) * .55; if (mode !== 'over') { wave(dt); const was = left; left -= dt; if (mode === 'play' && left < 10 && Math.ceil(left) !== Math.ceil(was) && left > 0) sound.tone({ f: left < 3 ? 1320 : 880, type: 'square', d: .06, g: .06 }); if (left <= 0) { left = 0; if (mode === 'demo') demo(); else finish(); } } else { card += dt; if (again.hidden && card > .5) again.hidden = false; if (idle > 18 && card > 18) { demo(); hint(me.hint); } }
    for (const f of foes) move(f, dt, rush); for (let i = foes.length; i--;) if (foes[i].gone) foes.splice(i, 1); cows.forEach((c, i) => herd(c, i, dt)); for (let i = shots.length; i--;) { const s = shots[i]; if (s.on) fly(s, dt); else if ((s.end += dt) > .3) shots.splice(i, 1); }
    for (let i = bits.length; i--;) { const b = bits[i]; b.t += dt; b.vy += 900 * u * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt; if (b.y > soil(b.x) + 8 * u || b.t > 3) bits.splice(i, 1); }
    for (const [l, life] of [[blots, 2.6], [pops, 1.15], [rings, 0]]) for (let i = l.length; i--;) if ((l[i].t += dt) > (life || l[i].d)) l.splice(i, 1);

    /* ---- draw it in ink */
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(back, 0, 0); g.setTransform(px, 0, 0, px, 0, 0); g.lineJoin = g.lineCap = 'round';
    for (const b of blots) { g.save(); g.globalAlpha = 1 - smooth(1.3, 2.6, b.t); g.translate(b.x, b.y); const s = ease.outBack(clamp(b.t / .14)); g.scale(s, s); g.fillStyle = b.ink; g.fill(b.p); g.restore(); }
    if (mode !== 'over') guide(); for (const f of foes) cone(f); for (const c of cows) cow(c); for (const f of foes) saucer(f);
    for (const b of bits) { g.save(); g.translate(b.x, b.y); g.rotate(b.a); const k = b.r / 100; g.scale(k, k); if (b.k === 'hull') { g.beginPath(); g.ellipse(0, 0, 52, 29, 0, b.side > 0 ? -Math.PI / 2 : Math.PI / 2, b.side > 0 ? Math.PI / 2 : Math.PI * 1.5); g.lineTo(b.side * 12, 6); g.lineTo(0, -8); g.closePath(); fill(b.ink); line(6); } else if (b.k === 'dome') { oval(0, 0, 47, 50, Math.PI, 0); g.lineTo(20, -10); g.lineTo(4, 4); g.lineTo(-18, -12); g.closePath(); fill(C(.24, 0, 0)); line(6); } else { oval(0, 0, 11); fill(b.ink === K ? R : b.ink); line(5); } g.restore(); }
    /* the beam: a line that thins out behind the head, and the rings it leaves */
    for (const s of shots) { const fade = s.on ? 1 : 1 - s.end / .3, tail = 560 * u; let rest = tail; g.save(); for (let i = s.way.length; i > 0 && rest > 0; i--) { const last = i === s.way.length; if (last && !s.on) continue; const x1 = last ? s.x : s.way[i][0], y1 = last ? s.y : s.way[i][1], [x0, y0] = s.way[i - 1], d = Math.hypot(x1 - x0, y1 - y0) || 1e-6, q = Math.min(1, rest / d); g.globalAlpha = fade * clamp(rest / tail); g.beginPath(); g.moveTo(x1, y1); g.lineTo(lerp(x1, x0, q), lerp(y1, y0, q)); line(10 * u); line(5.4 * u, R); rest -= d; } g.restore(); if (s.on) { star(s.x, s.y, 27 * u, .2, s.t * 14); fill(NONE); line(3 * u); oval(s.x, s.y, 7 * u); fill(R); } }
    for (const q of rings) { const v = q.t / q.d, s = q.s + q.grow * ease.out(v); g.save(); g.globalAlpha = 1 - smooth(.45, 1, v); g.translate(q.x, q.y); g.rotate(q.a); g.beginPath(); g.ellipse(0, 0, q.round ? s : s * .36, s, 0, 0, TAU); line((q.round ? 9 : 7) * u * (1 - v) + 3 * u); line((q.round ? 5 : 3.6) * u * (1 - v) + .6 * u, q.round ? M : R); g.restore(); }
    theGun(); for (const q of pops) { g.save(); g.globalAlpha = 1 - smooth(.7, 1.15, q.t); word(q.text, q.x, q.y - 46 * u * ease.out(clamp(q.t / 1.1)), ease.outBack(clamp(q.t / .18)) * q.size + .01, NONE, { edge: 4.4 * u, turn: -.05 }); g.restore(); }
    clock(); if (mode === 'over') poster();

    /* ---- and print it */
    const open = calm() || clean ? 0 : 1 - ease.out(clamp(t / 1.2)), z = small ? .8 : clamp(u, .8, 1.3), at = (i, x, y, ox, oy) => { const j = jolt[i]; j.vx += (-j.x * 380 - j.vx * 15) * real; j.vy += (-j.y * 380 - j.vy * 15) * real; j.x += j.vx * real; j.y += j.vy * real; return [(x + j.x * 2.2) * z + open * ox, (y + j.y * 2.2) * z + open * oy]; };
    plate.update(art); const shake = at(3, 0, 0, 0, 0); if (!rubbed) { const o = { w: cv.width, h: cv.height }; rubbed = target(gl, o.w, o.h, { format: 'rgba8' }); sheet = target(gl, o.w, o.h, { format: 'rgba8' }); pass(gl, wear, { uSize: [W, H], uPx: px, uPaper: 0 }, rubbed); pass(gl, wear, { uSize: [W, H], uPx: px, uPaper: 1 }, sheet); } pass(gl, print, { uArt: plate, uWear: rubbed, uSheet: sheet, uQuiet: top, uTitle: title, uSize: [W, H], uPx: px, uPitch: small ? 4.3 : clamp(5.6 * u, 4.4, 7), uA: at(0, 1.3, -.8, 46, -14), uB: at(1, -1.1, .9, -38, 26), uC: at(2, .7, 1.4, 12, 44), uD: [shake[0] * .5, shake[1] * .5] });
  });
});
