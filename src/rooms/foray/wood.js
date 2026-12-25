/*
 * The edge of the wood behind the sunflowers: four rows of trees, one behind the other, with low bushes at their feet.
 * Four trees are drawn by code (trunk, boughs, twenty thousand leaves each) and stand there in many sizes, each on its own card.
 * The far trees of the cloud forest come out of the same drawing.
 */
import { THREE } from '../../engine/three.js';
import { TAU, clamp, lerp, rng, smooth as ss } from '../../engine/math.js';
import { mat, mesh, drawn, turns } from './kit.js';
import { fieldY, woodD } from './land.js';
import { pathX } from './path.js';
const rest = turns(5);

/* the drawing: red is light, green the tone of the leaf, blue is wood. Four trees side by side with the light from the upper right, and along the foot of the picture a hedge that repeats without a seam */
const W = 2048, H = 960, TREE = 780, CELL = 512, HEDGE = 160;
/** where a tree stands in the drawing: its foot, and how high it is */
export const FOOT = (HEDGE + 10) / H, TALL = (TREE - 6) / H;
/* twigs full of leaves, twelve of them in five strengths of light. The crowns are put together from these */
async function twigs() {
  const R = rng(3), T = []; for (let l = 0; l < 5; l++) { await rest(); T.push(Array.from({ length: 12 }, (_, k) => {
    const c = document.createElement('canvas'); c.width = c.height = 60; const x = c.getContext('2d', { willReadFrequently: true }), dir = k / 12 * TAU + R(), n = 14 + R() * 6 | 0; x.strokeStyle = `rgb(${10 + l * 14},120,160)`; x.lineWidth = 1.1; x.beginPath(); x.moveTo(30 - Math.cos(dir) * 17, 30 - Math.sin(dir) * 14); x.lineTo(30 + Math.cos(dir) * 15, 30 + Math.sin(dir) * 12); x.stroke();
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * 2 - 1, a = dir + (i & 1 ? 1 : -1) * (0.45 + R() * 0.9) * (1.1 - t * 0.5), L = 7 + R() * 5.5, w = L * (0.42 + 0.16 * R()), px = 30 + Math.cos(dir) * t * 16 + (R() - 0.5) * 6, py = 30 + Math.sin(dir) * t * 13 + (R() - 0.5) * 6, c1 = Math.cos(a), s1 = Math.sin(a), mx = px + c1 * L * 0.42, my = py + s1 * L * 0.42, v = [14, 40, 84, 146, 214][l] * (0.72 + 0.5 * R()), g = 40 + R() * 215 | 0;
      for (const [o, q] of [[-1, 1], [1, 1.22]]) { x.fillStyle = `rgb(${Math.min(255, v * q) | 0},${g},0)`; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(mx - s1 * w * o, my + c1 * w * o, px + c1 * L, py + s1 * L); x.closePath(); x.fill(); } }
    return c; })); } return T;
}
export const trees = () => drawn(W, H, async (x, w, h) => {
  x.clearRect(0, 0, w, h); x.lineCap = 'round'; const T = await twigs();
  /* a cloud of leaves: dark below and inside, bright towards the light, open at the edge */
  const cloud = (Q, cx, cy, r, up) => Array.from({ length: Math.round(r * r * 0.0135) }, () => { const a = Q() * TAU, q = Q() ** 0.6 * (Q() < 0.12 ? 1.35 : 1), u = Math.cos(a) * q, v = Math.sin(a) * q; return [u, v, u * 0.55 - v * 0.85 + (Q() - 0.5) * 0.8]; }).sort((a, b) => a[2] - b[2]).forEach(([u, v, l]) => x.drawImage(T[clamp(1.6 + 1.9 * l + up, 0, 4.99) | 0][Q() * 12 | 0], cx + u * r * 1.25 - 30 | 0, cy + v * r * 0.76 - 30 | 0));
  /* a bough that gets thinner, round, with a light edge */
  const limb = (P, a, b) => { for (const [o, s, l] of a > 7 ? [[0, 1, 20], [0.16, 0.62, 48], [0.30, 0.24, 118]] : [[0, 1, 34]]) { x.strokeStyle = `rgb(${l},128,255)`; for (let j = 0; j < P.length - 1; j++) { const q = lerp(a, b, j / (P.length - 1)); x.lineWidth = q * s; x.beginPath(); x.moveTo(P[j][0] + q * o, P[j][1]); x.lineTo(P[j + 1][0] + q * o, P[j + 1][1]); x.stroke(); } } };
  /* how far it spreads, where the crown begins, how steep the boughs rise, how much it leans */
  for (const [c, [wide, low, steep, lean]] of [[1.05, 0.40, 0.50, 16], [0.80, 0.50, 0.95, -20], [1.12, 0.33, 0.36, -30], [0.94, 0.45, 0.70, 34]].entries()) {
    const Q = rng(100 + c * 7), C = [], B = []; x.save(); x.beginPath(); x.rect(c * CELL + 2, 0, CELL - 4, TREE + 14); x.clip(); x.translate((c + 0.5) * CELL, 0);
    const mid = (t) => [lean * t * t + 7 * Math.sin(t * 5 + c), TREE + 13 - t * 560], grow = (px, py, a, l, t, n) => { const P = [[px, py]], k = (Q() - 0.5) * 0.9, d = a; for (let j = 1; j < 7; j++) { a = d + k * j / 6 + (Q() - 0.5) * 0.25; px += Math.cos(a) * l / 6; py += Math.sin(a) * l / 6; P.push([px, py]); } B.push([P, t, t * 0.62]); if (n < 3) C.push([px, py, 27 + Q() * 19]); if (!n) return; const m = Q() < 0.45 ? 3 : 2; for (let i = 0; i < m; i++) grow(px, py, a + (i - (m - 1) / 2) * (0.62 + Q() * 0.4) + (Q() - 0.5) * 0.3, l * (0.62 + Q() * 0.22), t * 0.60, n - 1); };
    for (let i = 0; i < 9; i++) { const t = lerp(low, 1, (i / 8) ** 0.85), s = i & 1 ? 1 : -1, [px, py] = mid(t); grow(px, py, -Math.PI / 2 + s * (1.35 - steep * 0.55 - t * 0.75) + (Q() - 0.5) * 0.2, 112 * wide * (1.12 - 0.42 * t), 10 - 4.5 * t, 2); }
    /* the far side of the crown, then the wood, then what hangs towards us: the lower, the nearer */
    const put = (q, up) => { const r = q[2], m = CELL / 2 - 34 - r * 1.6; cloud(Q, clamp(q[0], -m, m), Math.max(q[1], r * 0.76 + 32), r, up + 0.7 * ss(TREE * 0.62, 60, q[1])); }, far = C.filter((_, i) => i % 5 < 1), near = C.filter((_, i) => i % 5 > 0).sort((a, b) => a[1] - b[1]);
    for (const q of far) { await rest(); put([q[0] * 0.9, q[1] + 10, q[2]], -1.5); } for (const q of B) limb(...q); limb(Array.from({ length: 25 }, (_, j) => mid(j / 24)), 25, 7); limb([[-7, TREE + 14], [-3, TREE - 24]], 26, 14); limb([[8, TREE + 14], [3, TREE - 20]], 24, 14);
    for (const q of near) { await rest(); put(q, 0); } for (let i = 0; i < 5; i++) if (c & 1) cloud(Q, mid(0.05 + i * 0.07)[0], mid(0.05 + i * 0.07)[1], 13 + Q() * 9, -1); x.restore();
  }
  /* the hedge: bushes in front of bushes, grass and stalks between them */
  const R = rng(12); x.beginPath(); x.rect(0, h - HEDGE, w, HEDGE); x.clip();
  for (let i = 0; i < 120; i++) { if (i % 6 === 0) await rest(); const px = R() * w, f = i / 120, r = 18 + R() * 25, y = h - 4 - (1 - f) * (HEDGE - 78) - R() * 6, up = -1.1 + 1.1 * f * R(), g = 40 + R() * 90, k = (R() - 0.5) * 46; for (const o of [-w, 0, w]) if (px + o > -90 && px + o < w + 90) { cloud(rng(900 + i), px + o, y, r, up); if (i % 3 === 0) { x.strokeStyle = `rgb(${g | 0},150,0)`; for (let j = 0; j < 5; j++) { x.lineWidth = 1.5; x.beginPath(); x.moveTo(px + o + j * 5, h); x.quadraticCurveTo(px + o + j * 5, h - 40, px + o + j * 8 + k * (0.3 + j * 0.2), h - 44 - ((i * 7 + j * 13) % 26)); x.stroke(); } } } }
}, { repeat: true });

export async function buildWood(uni, SHADE, uTr) {
  /* per corner: place, spot in the drawing, spot in leaf noise, height in the tree, tone, row */
  const p = [], q = [], m = [], k = [], ix = [], ex = pathX(-235), sunA = Math.atan2(0.40, 0.905), R = rng(5), PX = 0.025, NOISE = 0.14;
  const card = (pts) => { const o = p.length / 3; for (const [P, uv, n, r] of pts) { p.push(...P); q.push(...uv); m.push(...n); k.push(...r); } ix.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); };
  let last = 0, prev = 0; const gate = pathX(-259);
  /* the trees are lower where the sun stands, seen from the middle of the field and from its end */
  const gap = (a) => Math.exp(-(((a - sunA) / 0.17) ** 2));
  /* the nearest row first: what stands behind it is not drawn twice */
  [[0, 16.5, 1], [9, 20, 1.2], [22, 25, 1.55], [42, 31, 2.1]].forEach(([off, tall, big], row) => {
    /* two tall trees stand beside the way in, a third one bends over it from behind */
    const spots = [[[-7.4, 1.22], [7.9, 1.32]], [[1.4, 1.36]], [], []][row].map(([o, k]) => [gate + o, k]); for (let x = -165 + R() * 4; x < 165; x += 4.1 * big * (0.72 + 0.56 * R())) if (row > 1 || Math.abs(x - gate) > 11.5 - row * 5) spots.push([x, 0]);
    for (const [x, k] of spots) {
      const d = woodD(x) + off + (R() - 0.5) * 2.4 * big, to = [x - ex, d - 214], l = Math.hypot(...to), a = Math.atan2(to[0], to[1]), low = 1 - 0.62 * Math.max(gap(a), gap(Math.atan2(to[0], d - 237))), t = tall * (k || low * (0.66 + 0.24 * R())), w = t * CELL / TREE * (0.9 + 0.25 * R()) / 2, y = fieldY(x, d) - 0.5;
      /* the bright side of every tree looks to the sun */
      let c = R() * 4 | 0; while (c === last || c === prev) c = (c + 1) % 4; prev = last; last = c; const sx = to[1] / l * w, sz = to[0] / l * w, tone = k ? 0.10 : 0.12 + 0.8 * R(), jump = R() * 900, f = a > sunA ? -1 : 1;
      card([[-1, 0], [1, 0], [-1, 1], [1, 1]].map(([s, v]) => [[x + s * sx, y + v * t, -d + s * sz], [(c + 0.5 + s * f * 0.494) * CELL / W, FOOT + v * TALL], [jump + s * CELL / 2 * NOISE, v * TREE * NOISE], [v * 0.84, tone, row]]));
    }
    let along = row * 23, lx = 0, ld = 0, before = null; for (let i = 0; i <= 90; i++) { const s = i / 45 - 1, x = Math.sign(s) * Math.abs(s) ** 1.4 * 190, d = woodD(x) + off - 0.6; if (i) along += Math.hypot(x - lx, d - ld); lx = x; ld = d;
      const pair = [0, 1].map((v) => [[x, fieldY(x, d) - 0.6 + v * HEDGE * PX * big, -d], [along / (W * PX * big), v * HEDGE / H], [along / (PX * big) * NOISE, v * HEDGE * NOISE], [v * 0.23, 0.5, row]]); if (before) card([before[0], pair[0], before[1], pair[1]]); before = pair; }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(q, 2)); g.setAttribute('grain', new THREE.Float32BufferAttribute(m, 2)); g.setAttribute('row', new THREE.Float32BufferAttribute(k, 3)); g.setIndex(ix);
  const cx = pathX(-259).toFixed(2);
  const wood = mesh(g, mat('edge of the wood', `in vec3 position, row; in vec2 uv, grain; out vec3 vP; out vec2 vU, vM; out vec3 vR; void main(){ vP = position; vP.x += .16 * sin(uT * .55 + position.x * .11 + row.z) * row.x * row.x; vU = uv; vM = grain; vR = row; gl_Position = projectionMatrix * (viewMatrix * vec4(vP, 1.)); }`,
    `in vec3 vP, vR; in vec2 vU, vM; uniform sampler2D uTr; ${SHADE}
    void main(){ vec4 t = texture(uTr, vU); float al = t.a, n = tn(vM).x + .7 * tn(vM * 2.26 + 7.).y, row = vR.z, bark = ss(.35, .7, t.b); al = sat(al + n * al * (1. - al)); vec2 g = vec2((vP.x - ${cx}) / 3.5, (vP.y - 2.6) / 4.4); al *= ss(.72, 1.12, length(g) + .22 * tn(vP.xy * .45).x + row * .35); al *= 1. - uIn * step(.5, row); if (al < .22) discard;
      /* thin: the drawing out of focus tells how few leaves hang behind this one. There the sun comes through, through one leaf more than through the next */
      vec3 V = normalize(uEye - vP), D = -V; float s = max(dot(D, uSun), 0.), li = min(t.r / max(t.a, .4), 1.) * (1. + .4 * n), thin = 1. - ss(.35, 1., textureLod(uTr, vU, 3.6).a), own = t.g * t.g, h = vR.x; vec3 a = mix(vec3(.016, .031, .005), vec3(.056, .082, .010), .6 * vR.y + .4 * t.g);
      a = mix(a, vec3(.060, .044, .022) * (.55 + 1.5 * ss(-.15, .40, tn(vec2(vM.x * .9, vM.y * .10)).x + .3 * n)), bark);
      vec3 c = a * mix(vec3(.95, .62, .13), skyG(vec3(0., h, 0.)), uIn) * (.30 + 1.0 * h) * (.45 + 1.5 * li) + mix(vec3(.34, .27, .022), vec3(.16, .28, .040), uIn) * li * (.5 + own) * (.10 + .40 * h * h) * (1. - .7 * bark);
      c += mix(vec3(1.25, .86, .085), vec3(.30, .62, .11), uIn) * (pow(s, 6.) * .80 + pow(s, 40.) * 1.2) * (.05 + li * (.35 + .9 * own) + thin * (1. - bark) * (.10 + 1.5 * own)) * (.25 + .75 * h) * .62;
      if (uIn < .999) { vec3 A = air(normalize(vec3(D.x, max(D.y, 0.) * .6 + .03, D.z))); float low = 1. - ss(0., .55, h); c = mix(c, A * .92, (1. - uIn) * sat(.05 + .19 * row + .22 * low * (1. - .35 * step(row, .5)))); }
      o = vec4(mix(haze(c, vP, 1.05), mist(c, vP, 1.), uIn), sat((al - .42) / max(fwidth(al), .02) + .5)); }`, { uniforms: { ...uni, uTr }, side: THREE.DoubleSide, alphaToCoverage: true }), 7);
  await rest();
  /* the light that waits behind the leaves */
  const gg = new THREE.PlaneGeometry(1, 1); const glow = mesh(gg, mat('light behind the leaves', `in vec3 position; out vec2 vU; void main(){ vU = position.xy * 2.; gl_Position = projectionMatrix * (viewMatrix * vec4(${cx} + position.x * 17., 3.6 + position.y * 13., -262.5, 1.)); }`,
    `in vec2 vU; uniform float uIn; void main(){ float r = length(vU); float a = exp(-r * r * 5.) * ss(1., .6, r) * (1. - uIn) * (.94 + .06 * sin(uT * .7)); o = vec4(vec3(.95, .86, .22) * a * .85, 0.); }`, { uniforms: uni, blend: 'add', side: THREE.DoubleSide }), 8);
  return [wood, glow];
}
