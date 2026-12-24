/*
 * The edge of the wood behind the sunflowers: four rows of trees, one behind the other, with low bushes at their feet.
 * Six trees are drawn by code (trunk, boughs, a few thousand leaves each) and stand there in many sizes, each on its own card.
 */
import { THREE } from '../../engine/three.js';
import { TAU, rng } from '../../engine/math.js';
import { mat, mesh, drawn, u, rest } from './kit.js';
import { fieldY, woodD } from './land.js';
import { pathX } from './path.js';

/* the drawing: six trees side by side, and along the foot of the picture a hedge that repeats without a seam */
const W = 2048, H = 640, TREE = 512, CELL = 340, HEDGE = 120;
const sheet = () => drawn(W, H, async (x, w, h) => {
  x.clearRect(0, 0, w, h); const R = rng(12);
  /* everything that runs over the right end comes in again on the left */
  const wrap = (px, r, seed, f) => { for (const o of [-w, 0, w]) if (px + o > -r && px + o < w + r) { x.save(); x.translate(px + o, 0); f(rng(seed)); x.restore(); } };
  const clump = (Q, cx, cy, r, tones, v) => tones.forEach((l, k) => { const s = [1, 0.84, 0.62, 0.42][k], ox = cx + r * 0.20 * k, oy = cy - r * 0.17 * k; x.fillStyle = `rgb(${l},${v},0)`; x.beginPath(); const n = Math.round([64, 44, 30, 14][k] * (r / 36) ** 1.4); for (let i = 0; i < n; i++) { const a = Q() * TAU, q = Math.sqrt(Q()) * r * s, z = 2.1 + Q() * 3.6, px = ox + Math.cos(a) * q * 1.2, py = oy + Math.sin(a) * q * 0.78, t = Q() * 3.14; x.moveTo(px + Math.cos(t) * z, py + Math.sin(t) * z); x.ellipse(px, py, z, z * 0.5, t, 0, TAU); } x.fill(); });
  for (let c = 0; c < 6; c++) {
    await rest(); const Q = rng(100 + c * 7), hh = 440 + R() * 52, rad = 62 + R() * 22, lean = (Q() - 0.5) * 44, top = TREE - hh * 0.66, n = 13 + Q() * 6 | 0; x.save(); x.beginPath(); x.rect(c * CELL + 2, 0, CELL - 4, TREE + 6); x.clip(); x.translate((c + 0.5) * CELL, 0);
    const spots = Array.from({ length: n }, (_, i) => { const a = i * 2.4 + Q(), q = Math.sqrt((i + 0.5) / n); return [lean + Math.cos(a) * q * rad, top + Math.sin(a) * q * hh * 0.27, 24 + Q() * 20]; }).sort((a, b) => b[1] - a[1]);
    x.strokeStyle = 'rgb(26,60,0)'; x.lineCap = 'round'; x.lineWidth = 9 + rad * 0.07; x.beginPath(); x.moveTo(0, TREE + 6); x.quadraticCurveTo(lean * 0.1, TREE - hh * 0.3, lean * 0.8, top + 12); x.stroke();
    for (const [cx, cy] of spots) { const f = 0.45 + Q() * 0.45; x.lineWidth = 2.4 + Q() * 3; x.beginPath(); x.moveTo(lean * 0.8 * f, TREE - (hh * 0.66 - 12) * f); x.quadraticCurveTo(lean * f + (cx - lean) * 0.2, (cy + TREE - hh * 0.66 * f) / 2, cx, cy); x.stroke(); }
    for (const [cx, cy, r] of spots) clump(Q, cx, cy, r, [30 + Q() * 16 | 0, 86, 160, 245], 128); x.restore();
  }
  for (let i = 0; i < 74; i++) { await rest(); const px = (i + R()) / 74 * w, r = 16 + R() * 24, y = h - 8 - R() * 50, v = 30 + R() * 200 | 0; wrap(px, 60, 900 + i, (Q) => clump(Q, 0, y, r, [18, 46, 84], v)); }
}, { repeat: true });

export async function buildWood(uni, SHADE) {
  /* per corner: place, spot in the drawing, spot in leaf noise, height in the tree, tone, row */
  const p = [], q = [], m = [], k = [], ix = [], ex = pathX(-235), sunA = Math.atan2(0.40, 0.905), R = rng(5), PX = 0.0333, NOISE = 0.21;
  const card = (pts) => { const o = p.length / 3; for (const [P, uv, n, r] of pts) { p.push(...P); q.push(...uv); m.push(...n); k.push(...r); } ix.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); };
  let last = 0, prev = 0; const gate = pathX(-259);
  /* the nearest row first: what stands behind it is not drawn twice */
  [[0, 16.5, 1], [9, 20, 1.2], [22, 25, 1.55], [42, 31, 2.1]].forEach(([off, tall, big], row) => {
    /* two tall trees stand beside the way in, a third one bends over it from behind */
    const spots = [[[-7.4, 1.22], [7.9, 1.32]], [[1.4, 1.36]], [], []][row].map(([o, k]) => [gate + o, k]); for (let x = -165 + R() * 4; x < 165; x += 4.1 * big * (0.72 + 0.56 * R())) if (row > 1 || Math.abs(x - gate) > 11.5 - row * 5) spots.push([x, 0]);
    for (const [x, k] of spots) {
      const d = woodD(x) + off + (R() - 0.5) * 2.4 * big, to = [x - ex, d - 214], l = Math.hypot(...to), a = Math.atan2(to[0], to[1]), low = 1 - 0.58 * Math.exp(-(((a - sunA) / 0.17) ** 2)), t = tall * (k || low * (0.66 + 0.24 * R())), w = t * CELL / TREE * (0.9 + 0.25 * R()) / 2, y = fieldY(x, d) - 0.5;
      let c = R() * 6 | 0; while (c === last || c === prev) c = (c + 1) % 6; prev = last; last = c; const sx = to[1] / l * w, sz = to[0] / l * w, tone = k ? 0.10 : 0.12 + 0.8 * R(), jump = R() * 900;
      card([[-1, 0], [1, 0], [-1, 1], [1, 1]].map(([s, v]) => [[x + s * sx, y + v * t, -d + s * sz], [(c + 0.5 + s * 0.494) * CELL / W, (HEDGE + 10 + v * (TREE - 6)) / H], [jump + s * CELL / 2 * NOISE, v * TREE * NOISE], [v * 0.84, tone, row]]));
    }
    let along = row * 23, lx = 0, ld = 0, before = null; for (let i = 0; i <= 90; i++) { const s = i / 45 - 1, x = Math.sign(s) * Math.abs(s) ** 1.4 * 190, d = woodD(x) + off - 0.6; if (i) along += Math.hypot(x - lx, d - ld); lx = x; ld = d;
      const pair = [0, 1].map((v) => [[x, fieldY(x, d) - 0.6 + v * HEDGE * PX * big, -d], [along / (W * PX * big), v * HEDGE / H], [along / (PX * big) * NOISE, v * HEDGE * NOISE], [v * HEDGE / TREE, -1, row]]); if (before) card([before[0], pair[0], before[1], pair[1]]); before = pair; }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(q, 2)); g.setAttribute('grain', new THREE.Float32BufferAttribute(m, 2)); g.setAttribute('row', new THREE.Float32BufferAttribute(k, 3)); g.setIndex(ix);
  const cx = pathX(-259).toFixed(2);
  await rest();
  const wood = mesh(g, mat('edge of the wood', `in vec3 position, row; in vec2 uv, grain; out vec3 vP; out vec2 vU, vM; out vec3 vR; void main(){ vP = position; vP.x += .16 * sin(uT * .55 + position.x * .11 + row.z) * row.x * row.x; vU = uv; vM = grain; vR = row; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
    `in vec3 vP, vR; in vec2 vU, vM; uniform sampler2D uLine; ${SHADE}
    void main(){ vec4 t = texture(uLine, vU); float al = t.a, leaf = tn(vM).x + .7 * tn(vM * 2.26 + 7.).y, row = vR.z; al = sat(al + leaf * (.16 + 1.5 * al * (1. - al)) - .07 * al); vec2 g = vec2((vP.x - ${cx}) / 3.5, (vP.y - 2.6) / 4.4); al *= ss(.72, 1.12, length(g) + .22 * tn(vP.xy * .45).x + row * .35); al *= 1. - uIn * step(.5, row); if (al < .22) discard;
      vec3 V = normalize(uEye - vP), D = -V; float s = max(dot(D, uSun), 0.), li = t.r * (1. + .9 * leaf), v = vR.y < 0. ? t.g : vR.y, h = vR.x; vec3 a = mix(vec3(.018, .034, .005), vec3(.050, .078, .010), v);
      vec3 c = a * mix(vec3(.95, .62, .13), skyG(vec3(0., h, 0.)), uIn) * (.30 + 1.0 * h) + mix(vec3(.34, .27, .022), vec3(.16, .28, .040), uIn) * li * (.05 + .30 * h * h); c += mix(vec3(1.25, .86, .085), vec3(.30, .62, .11), uIn) * (pow(s, 6.) * .80 + pow(s, 40.) * 1.2) * (.18 + .82 * li) * (.25 + .75 * h) * .62;
      if (uIn < .999) { vec3 A = air(normalize(vec3(D.x, max(D.y, 0.) * .6 + .03, D.z))); float low = 1. - ss(0., .55, h); c = mix(c, A * .92, (1. - uIn) * sat(.05 + .19 * row + .22 * low * (1. - .35 * step(row, .5)))); }
      o = vec4(mix(haze(c, vP, 1.05), mist(c, vP, 1.), uIn), sat((al - .42) / max(fwidth(al), .02) + .5)); }`, { uniforms: { ...uni, uLine: u(await sheet()) }, side: THREE.DoubleSide, alphaToCoverage: true }), 7);
  await rest();
  /* the light that waits behind the leaves */
  const gg = new THREE.PlaneGeometry(1, 1); const glow = mesh(gg, mat('light behind the leaves', `in vec3 position; out vec2 vU; void main(){ vU = position.xy * 2.; gl_Position = projectionMatrix * viewMatrix * vec4(${cx} + position.x * 17., 3.6 + position.y * 13., -262.5, 1.); }`,
    `in vec2 vU; uniform float uIn; void main(){ float r = length(vU); float a = exp(-r * r * 5.) * ss(1., .6, r) * (1. - uIn) * (.94 + .06 * sin(uT * .7)); o = vec4(vec3(.95, .86, .22) * a * .85, 0.); }`, { uniforms: uni, blend: 'add', side: THREE.DoubleSide }), 8);
  return [wood, glow];
}
